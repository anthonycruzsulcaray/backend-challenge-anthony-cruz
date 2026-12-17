import { describe, expect, it, vi } from 'vitest';
import { PostgresPromotionRepository } from '../../../../src/infrastructure/repository/postgres-promotion.repository.ts';

describe('Repositorio PostgreSQL de promociones', () => {
  it('devuelve null si el reporte no contiene una promoción', async () => {
    const findReport = vi.fn().mockResolvedValue({ rows: [] });
    const repository = new PostgresPromotionRepository({ findReport } as never);

    await expect(repository.findReport('missing')).resolves.toBeNull();
    expect(findReport).toHaveBeenCalledWith('missing');
  });

  it('convierte todos los contadores válidos del reporte a números', async () => {
    const findReport = vi.fn().mockResolvedValue({
      rows: [{
        promotion_uuid: 'promotion-1',
        confirmed: '2',
        pending: '1',
        waiting: '3',
        failed: '4',
        quarantined: '0',
      }],
    });
    const repository = new PostgresPromotionRepository({ findReport } as never);

    await expect(repository.findReport('promotion-1')).resolves.toEqual({
      promotionUuid: 'promotion-1',
      confirmed: 2,
      pending: 1,
      waiting: 3,
      failed: 4,
      quarantined: 0,
    });
  });

  it('rechaza contadores negativos y no enteros', async () => {
    for (const invalidCount of ['-1', '1.5']) {
      const findReport = vi.fn().mockResolvedValue({
        rows: [{
          promotion_uuid: 'promotion-1',
          confirmed: invalidCount,
          pending: '0',
          waiting: '0',
          failed: '0',
          quarantined: '0',
        }],
      });
      const repository = new PostgresPromotionRepository({ findReport } as never);

      await expect(repository.findReport('promotion-1')).rejects.toThrow(
        'El conteo del reporte de promoción no es un entero seguro.',
      );
    }
  });
});
