import { randomUUID } from 'node:crypto';
import { Promotion } from '../../domain/promotion/entity/promotion.entity.ts';
import type { PromotionRepository } from '../../domain/promotion/repository/promotion.repository.ts';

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
