import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPromotion, getClaim } from './client.ts';

const promotionResponse = {
  promotion_uuid: 'c594673e-faa2-4c87-94f8-a207b827a999',
  capacity: 25,
  starts_at: '2030-01-01T15:00:00.000Z',
  ends_at: '2030-01-02T15:00:00.000Z',
  created_at: '2029-12-01T15:00:00.000Z',
  status: 'SCHEDULED',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('cliente HTTP', () => {
  it('envía los campos de creación de promoción con los nombres del contrato HTTP', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify(promotionResponse), { status: 201 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await createPromotion({
      capacity: 25,
      starts_at: '2030-01-01T15:00:00.000Z',
      ends_at: '2030-01-02T15:00:00.000Z',
    });

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3000/promotions', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        capacity: 25,
        starts_at: '2030-01-01T15:00:00.000Z',
        ends_at: '2030-01-02T15:00:00.000Z',
      }),
    });
  });

  it('muestra los mensajes de error que devuelve la API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            statusCode: 404,
            message: 'El reclamo no existe.',
          }),
          { status: 404 },
        ),
      ),
    );

    await expect(
      getClaim('7c4219c9-a0d3-4f13-8b79-f14f090c6970'),
    ).rejects.toMatchObject({
      message: 'El reclamo no existe.',
      statusCode: 404,
    });
  });

  it('rechaza respuestas exitosas que no respetan el contrato tipado', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ promotion_uuid: 'inválido' }), {
          status: 201,
        }),
      ),
    );

    await expect(
      createPromotion({
        capacity: 25,
        starts_at: '2030-01-01T15:00:00.000Z',
        ends_at: '2030-01-02T15:00:00.000Z',
      }),
    ).rejects.toThrow(
      'La API devolvió los datos de promoción en un formato no válido.',
    );
  });
});
