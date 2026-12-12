import { randomUUID } from 'node:crypto';
import { Promotion } from '../../domain/promotions/promotion.js';
import type { PromotionRepository } from '../../domain/promotions/promotion.repository.js';

export const PROMOTION_REPOSITORY = Symbol('PROMOTION_REPOSITORY');

export interface CreatePromotionInput {
  capacity: number;
  startsAt: Date;
  endsAt: Date;
}

export class CreatePromotionUseCase {
  constructor(
    private readonly promotionRepository: PromotionRepository,
    private readonly generateId: () => string = randomUUID,
    private readonly getCurrentTime: () => Date = () => new Date(),
  ) {}

  async execute(input: CreatePromotionInput): Promise<Promotion> {
    const promotion = Promotion.create({
      ...input,
      id: this.generateId(),
      createdAt: this.getCurrentTime(),
    });

    await this.promotionRepository.save(promotion);

    return promotion;
  }
}
