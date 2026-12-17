import { describe, expect, it, vi } from 'vitest';
import { CreatePromotionUseCase } from '../../../../src/application/use-cases/promotion/create-promotion.use-case.ts';
import type { Promotion } from '../../../../src/domain/promotion/entity/promotion.entity.ts';

describe('Caso de uso: crear promoción', () => {
  it('persiste y devuelve la promoción creada', async () => {
    const save = vi
      .fn<(promotion: Promotion) => Promise<void>>()
      .mockResolvedValue();
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const input = {
      capacity: 25,
      startsAt: new Date('2026-01-02T00:00:00.000Z'),
      endsAt: new Date('2026-01-03T00:00:00.000Z'),
    };
    const useCase = new CreatePromotionUseCase(
      { save },
      () => 'promotion-1',
      () => createdAt,
    );

    const startsAt = new Date('2026-01-02T00:00:00.000Z');
    const endsAt = new Date('2026-01-03T00:00:00.000Z');
    const promotion = await useCase.execute({
      capacity: 25,
      startsAt,
      endsAt,
    });

    expect(promotion.uuid).toBe('promotion-1');
    expect(promotion.capacity).toBe(25);
    expect(promotion.startsAt).toEqual(startsAt);
    expect(promotion.endsAt).toEqual(endsAt);
    expect(promotion.createdAt).toEqual(now);
    expect(save).toHaveBeenCalledWith(promotion);
  });

  it('genera el identificador y la fecha de creación por defecto', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const useCase = new CreatePromotionUseCase({ save });

    const promotion = await useCase.execute({
      capacity: 1,
      startsAt: new Date('2099-01-01T00:00:00.000Z'),
      endsAt: new Date('2099-01-02T00:00:00.000Z'),
    });

    expect(promotion.uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(promotion.createdAt).toBeInstanceOf(Date);
    expect(save).toHaveBeenCalledWith(promotion);
  });
});
