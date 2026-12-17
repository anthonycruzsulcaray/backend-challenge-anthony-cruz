import type { ClaimStatus } from '../../../../domain/claim/entity/claim.entity.ts';

export interface PostgresClaimRow {
  uuid: string;
  promotion_uuid: string;
  user_uuid: string;
  status: ClaimStatus;
  created_at: Date;
}

export interface PostgresPromotionClaimRow {
  capacity: string;
  occupied_count: string;
  starts_at: Date;
  ends_at: Date;
}

export interface PostgresCurrentTimeRow {
  now: Date;
}

export interface PostgresPromotionActiveRow {
  is_active: boolean;
}
