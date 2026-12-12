import { Injectable } from '@nestjs/common';
import type { PromotionRepository } from '../../domain/promotion/repository/promotion.repository.ts';
import type { Promotion } from '../../domain/promotion/entity/promotion.entity.ts';
import { toPostgresPromotionEntity } from '../persistence/postgres/entity/postgres-promotion.entity.ts';
import { PostgresPromotionQuery } from '../persistence/postgres/query/postgres-promotion.query.ts';

@Injectable()
export class PostgresPromotionRepository implements PromotionRepository {
  constructor(private readonly promotionQuery: PostgresPromotionQuery) {}

  async save(promotion: Promotion): Promise<void> {
    await this.promotionQuery.insert(toPostgresPromotionEntity(promotion));
  }
}
