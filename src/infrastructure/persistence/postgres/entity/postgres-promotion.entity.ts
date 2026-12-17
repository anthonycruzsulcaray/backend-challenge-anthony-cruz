import type { Promotion } from '../../../../domain/promotion/entity/promotion.entity.ts';

export interface PostgresPromotionEntity {
  uuid: string;
  capacity: number;
  starts_at: Date;
  ends_at: Date;
  created_at: Date;
}

export interface PostgresPromotionReportRow {
  promotion_uuid: string;
  confirmed: string;
  pending: string;
  waiting: string;
  failed: string;
  quarantined: string;
}

export interface PostgresPromotionClaimRow {
  capacity: string;
  occupied_count: string;
  starts_at: Date;
  ends_at: Date;
}

export interface PostgresPromotionMaintenanceRow {
  uuid: string;
}

export interface PostgresPromotionActiveRow {
  is_active: boolean;
}

export interface PostgresCurrentTimeRow {
  now: Date;
}

export function toPostgresPromotionEntity(
  promotion: Promotion,
): PostgresPromotionEntity {
  return {
    uuid: promotion.uuid,
    capacity: promotion.capacity,
    starts_at: promotion.startsAt,
    ends_at: promotion.endsAt,
    created_at: promotion.createdAt,
  };
}

export interface PostgresPromotionReportRow {
  promotion_uuid: string;
  confirmed: string;
  pending: string;
  waiting: string;
  failed: string;
  quarantined: string;
}
