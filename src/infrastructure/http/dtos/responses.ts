import type { ClaimStatus } from '../../../domain/claim/entity/claim.entity.ts';
import type { PromotionStatus } from '../../../domain/promotion/entity/promotion.entity.ts';

export interface ClaimResponse {
  claim_uuid: string;
  promotion_uuid: string;
  status: ClaimStatus;
  created_at: string;
}

export interface CreatePromotionResponse {
  promotion_uuid: string;
  capacity: number;
  starts_at: string;
  ends_at: string;
  created_at: string;
  status: PromotionStatus;
}

export interface PromotionReportResponse {
  promotion_uuid: string;
  confirmed: number;
  pending: number;
  waiting: number;
  failed: number;
  quarantined: number;
}
