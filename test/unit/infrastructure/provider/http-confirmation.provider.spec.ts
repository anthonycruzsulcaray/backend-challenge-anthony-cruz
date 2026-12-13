import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpConfirmationProvider } from '../../../../src/infrastructure/provider/http-confirmation.provider.ts';

const input = {
  claimUuid: 'claim-1',
  userUuid: 'user-1',
  promotionUuid: 'promotion-1',
};

function createProvider(): HttpConfirmationProvider {
  return new HttpConfirmationProvider(
    new ConfigService({
      confirmationProvider: { url: 'http://provider:9000/', timeoutMs: 100 },
    }),
  );
}

describe('Adaptador HTTP de confirmaciones', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    [200, 'CONFIRMED'],
    [200, 'REJECTED'],
    [409, 'CONFIRMED'],
    [409, 'REJECTED'],
    [422, 'REJECTED'],
  ] as const)(
    'devuelve el estado %s / %s y envía la referencia idempotente',
    async (httpStatus, status) => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ claim_ref: input.claimUuid, status }), {
          status: httpStatus,
        }),
      );
      vi.stubGlobal('fetch', fetchMock);
      const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');

      await expect(createProvider().confirm(input)).resolves.toBe(status);
      expect(fetchMock).toHaveBeenCalledOnce();
      expect(fetchMock).toHaveBeenCalledWith(
        new URL('http://provider:9000/v1/confirmations'),
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            claim_ref: input.claimUuid,
            user_id: input.userUuid,
            promo_id: input.promotionUuid,
          }),
          signal: expect.any(AbortSignal),
        }),
      );
      expect(timeoutSpy).toHaveBeenCalledWith(100);
    },
  );

  it.each([400, 500, 503])(
    'rechaza el estado HTTP inesperado o transitorio %s',
    async (status) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(new Response('', { status })),
      );

      await expect(createProvider().confirm(input)).rejects.toThrow(
        `Estado HTTP inesperado del proveedor de confirmaciones: ${status}`,
      );
    },
  );

  it('reutiliza la misma referencia al reintentar un reclamo', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(
        async () =>
          new Response(
            JSON.stringify({ claim_ref: input.claimUuid, status: 'CONFIRMED' }),
            { status: 409 },
          ),
      );
    vi.stubGlobal('fetch', fetchMock);
    const provider = createProvider();

    await provider.confirm(input);
    await provider.confirm(input);

    expect(fetchMock.mock.calls[0][1].body).toBe(
      fetchMock.mock.calls[1][1].body,
    );
  });

  it.each([
    [200, { claim_ref: 'other-claim', status: 'CONFIRMED' }],
    [422, { claim_ref: input.claimUuid, status: 'CONFIRMED' }],
    [409, { claim_ref: input.claimUuid, status: 'PENDING' }],
    [409, { status: 'CONFIRMED' }],
    [409, null],
  ] as const)(
    'rechaza el cuerpo inválido para HTTP %s',
    async (status, body) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(new Response(JSON.stringify(body), { status })),
      );

      await expect(createProvider().confirm(input)).rejects.toThrow(
        'La respuesta del proveedor de confirmaciones no es válida.',
      );
    },
  );

  it('rechaza una respuesta que no contiene JSON válido', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('invalid json', { status: 200 })),
    );

    await expect(createProvider().confirm(input)).rejects.toThrow();
  });

  it('aborta la solicitud cuando se agota el tiempo configurado', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: URL, options: RequestInit) => {
        return new Promise((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => {
            reject(options.signal?.reason);
          });
        });
      }),
    );

    await expect(createProvider().confirm(input)).rejects.toMatchObject({
      name: 'TimeoutError',
    });
  });

  it('propaga los errores de red', async () => {
    const networkError = new TypeError('Network failure');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(networkError));

    await expect(createProvider().confirm(input)).rejects.toBe(networkError);
  });
});
