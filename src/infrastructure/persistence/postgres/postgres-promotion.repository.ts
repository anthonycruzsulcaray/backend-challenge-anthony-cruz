import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import type { PromotionRepository } from '../../../domain/promotions/promotion.repository.js';
import type { Promotion } from '../../../domain/promotions/promotion.js';
import { POSTGRES_POOL } from './postgres.constants.js';

@Injectable()
export class PostgresPromotionRepository implements PromotionRepository {
  constructor(@Inject(POSTGRES_POOL) private readonly pool: Pool) {}

  async save(promotion: Promotion): Promise<void> {
    await this.pool.query(
      `INSERT INTO promotions (
        id,
        capacity,
        starts_at,
        ends_at,
        created_at
      ) VALUES ($1, $2, $3, $4, $5)`,
      [
        promotion.id,
        promotion.capacity,
        promotion.startsAt,
        promotion.endsAt,
        promotion.createdAt,
      ],
    );
  }
}
