export type PromotionStatus = 'SCHEDULED' | 'ACTIVE' | 'EXPIRED';

export type ClaimStatus = 'PENDING' | 'WAITING' | 'CONFIRMED' | 'FAILED';

export interface CreatePromotionRequest {
  capacity: number;
  starts_at: string;
  ends_at: string;
}

export interface CreateClaimRequest {
  user_uuid: string;
}

export interface PromotionResponse extends CreatePromotionRequest {
  promotion_uuid: string;
  created_at: string;
  status: PromotionStatus;
}

export interface ClaimResponse {
  claim_uuid: string;
  promotion_uuid: string;
  status: ClaimStatus;
  created_at: string;
}

export interface PromotionReportResponse {
  promotion_uuid: string;
  confirmed: number;
  pending: number;
  waiting: number;
  failed: number;
  quarantined: number;
}
