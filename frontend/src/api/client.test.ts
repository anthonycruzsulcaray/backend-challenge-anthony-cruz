import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createClaim,
  createPromotion,
  getClaim,
  getPromotionReport,
} from './client.ts';

const promotionResponse = {
  promotionUuid: 'c594673e-faa2-4c87-94f8-a207b827a999',
  capacity: 25,
  startsAt: '2030-01-01T15:00:00.000Z',
  endsAt: '2030-01-02T15:00:00.000Z',
  createdAt: '2029-12-01T15:00:00.000Z',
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

    const promotion = await createPromotion({
      capacity: 25,
      starts_at: '2030-01-01T15:00:00.000Z',
      ends_at: '2030-01-02T15:00:00.000Z',
    });

    expect(promotion).toEqual({
      promotionUuid: promotionResponse.promotionUuid,
      capacity: promotionResponse.capacity,
      startsAt: promotionResponse.startsAt,
      endsAt: promotionResponse.endsAt,
      createdAt: promotionResponse.createdAt,
      status: promotionResponse.status,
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

  it('envía el UUID de usuario con el nombre del contrato', async () => {
    const claimResponse = {
      claimUuid: '7c4219c9-a0d3-4f13-8b79-f14f090c6970',
      promotionUuid: 'c594673e-faa2-4c87-94f8-a207b827a999',
      status: 'PENDING',
      createdAt: '2029-12-01T15:00:00.000Z',
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify(claimResponse), { status: 201 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      createClaim(claimResponse.promotionUuid, {
        user_uuid: '550e8400-e29b-41d4-a716-446655440000',
      }),
    ).resolves.toEqual(claimResponse);

    expect(fetchMock).toHaveBeenCalledWith(
      `http://localhost:3000/promotions/${claimResponse.promotionUuid}/claims`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_uuid: '550e8400-e29b-41d4-a716-446655440000',
        }),
      },
    );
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

  it('lee el reporte con el identificador de promoción camelCase', async () => {
    const report = {
      promotionUuid: 'c594673e-faa2-4c87-94f8-a207b827a999',
      confirmed: 2,
      pending: 1,
      waiting: 3,
      failed: 0,
      quarantined: 0,
    };
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify(report), { status: 200 }),
      ),
    );

    await expect(getPromotionReport(report.promotionUuid)).resolves.toEqual(
      report,
    );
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
