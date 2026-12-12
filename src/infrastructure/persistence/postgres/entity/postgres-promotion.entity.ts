import type { Promotion } from '../../../../domain/promotion/entity/promotion.entity.ts';

export interface PostgresPromotionEntity {
  id: string;
  capacity: number;
  starts_at: Date;
  ends_at: Date;
  created_at: Date;
}

export function toPostgresPromotionEntity(
  promotion: Promotion,
): PostgresPromotionEntity {
  return {
    id: promotion.id,
    capacity: promotion.capacity,
    starts_at: promotion.startsAt,
    ends_at: promotion.endsAt,
    created_at: promotion.createdAt,
  };
}
