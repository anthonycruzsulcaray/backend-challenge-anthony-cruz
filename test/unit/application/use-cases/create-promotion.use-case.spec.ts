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

    const promotion = await useCase.execute(input);

    expect(promotion).toEqual({
      uuid: 'promotion-1',
      capacity: input.capacity,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      createdAt,
    });
    expect(save).toHaveBeenCalledWith(promotion);
  });
});
