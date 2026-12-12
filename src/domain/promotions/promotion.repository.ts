import type { Promotion } from './promotion.js';

export interface PromotionRepository {
  save(promotion: Promotion): Promise<void>;
}
