import type { Promotion } from '../entity/promotion.entity.ts';

export const PROMOTION_REPOSITORY = Symbol('PROMOTION_REPOSITORY');

export interface PromotionRepository {
  save(promotion: Promotion): Promise<void>;
}
