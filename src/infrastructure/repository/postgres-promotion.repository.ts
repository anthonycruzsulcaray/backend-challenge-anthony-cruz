import { Injectable } from '@nestjs/common';
import type { PromotionRepository } from '../../domain/promotion/repository/promotion.repository.ts';
import type { Promotion } from '../../domain/promotion/entity/promotion.entity.ts';
import type { PromotionReport } from '../../domain/promotion/entity/promotion-report.entity.ts';
import type { PromotionReportRepository } from '../../domain/promotion/repository/promotion-report.repository.ts';
import { toPostgresPromotionEntity } from '../persistence/postgres/entity/postgres-promotion.entity.ts';
import { PostgresPromotionQuery } from '../persistence/postgres/query/postgres-promotion.query.ts';

@Injectable()
export class PostgresPromotionRepository
  implements PromotionRepository, PromotionReportRepository
{
  constructor(private readonly promotionQuery: PostgresPromotionQuery) {}

  async save(promotion: Promotion): Promise<void> {
    const postgresPromotion = toPostgresPromotionEntity(promotion);

    await this.promotionQuery.insert(postgresPromotion);
  }

  async findReport(promotionUuid: string): Promise<PromotionReport | null> {
    const result = await this.promotionQuery.findReport(promotionUuid);
    const row = result.rows[0];
    if (!row) {
      return null;
    }

    return {
      promotionUuid: row.promotion_uuid,
      confirmed: this.toSafeCount(row.confirmed),
      pending: this.toSafeCount(row.pending),
      waiting: this.toSafeCount(row.waiting),
      failed: this.toSafeCount(row.failed),
      quarantined: this.toSafeCount(row.quarantined),
    };
  }

  private toSafeCount(value: string): number {
    const count = Number(value);
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new Error('El conteo del reporte de promoción no es un entero seguro.');
    }
    return count;
  }
}
