import { randomUUID } from 'node:crypto';
import type { CreatePromotion as CreatePromotion } from '../../domain/promotion/entity/create-promotion-input.entity.ts';
import { Promotion } from '../../domain/promotion/entity/promotion.entity.ts';
import type { PromotionRepository } from '../../domain/promotion/repository/promotion.repository.ts';

export class CreatePromotionUseCase {
  constructor(
    private readonly promotionRepository: PromotionRepository,
    private readonly generateUuid: () => string = randomUUID,
    private readonly getCurrentTime: () => Date = () => new Date(),
  ) {}

  async execute(input: CreatePromotion): Promise<Promotion> {
    const promotionProperties = {
      uuid: this.generateUuid(),
      capacity: input.capacity,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      createdAt: this.getCurrentTime(),
    };
    const promotion = Promotion.create(promotionProperties);

    await this.promotionRepository.save(promotion);

    return promotion;
  }
}
