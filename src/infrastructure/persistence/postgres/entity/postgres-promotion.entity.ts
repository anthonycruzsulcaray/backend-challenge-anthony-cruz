import type { Promotion } from '../../../../domain/promotion/entity/promotion.entity.ts';

export interface PostgresPromotionEntity {
  uuid: string;
  capacity: number;
  starts_at: Date;
  ends_at: Date;
  created_at: Date;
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
