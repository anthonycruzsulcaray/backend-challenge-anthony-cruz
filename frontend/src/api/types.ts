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

export interface PromotionResponse {
  promotionUuid: string;
  capacity: number;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  status: PromotionStatus;
}

export interface ClaimResponse {
  claimUuid: string;
  promotionUuid: string;
  status: ClaimStatus;
  createdAt: string;
}

export interface PromotionReportResponse {
  promotionUuid: string;
  confirmed: number;
  pending: number;
  waiting: number;
  failed: number;
  quarantined: number;
}
