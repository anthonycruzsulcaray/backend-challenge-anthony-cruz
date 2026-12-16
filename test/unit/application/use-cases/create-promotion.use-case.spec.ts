import { describe, expect, it, vi } from 'vitest';
import { CreatePromotionUseCase } from '../../../../src/application/use-cases/promotion/create-promotion.use-case.ts';
import type { Promotion } from '../../../../src/domain/promotion/entity/promotion.entity.ts';

describe('Caso de uso: crear promoción', () => {
  it('persiste y devuelve la promoción creada', async () => {
    const save = vi
      .fn<(promotion: Promotion) => Promise<void>>()
      .mockResolvedValue();
    const now = new Date('2026-01-01T00:00:00.000Z');
    const useCase = new CreatePromotionUseCase(
      { save },
      () => 'promotion-1',
      () => now,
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
});
