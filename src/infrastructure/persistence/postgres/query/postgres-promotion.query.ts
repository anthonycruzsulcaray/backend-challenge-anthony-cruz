import { Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_DATABASE_NAMES } from '../constants/postgres.constants.ts';
import { PostgresConfig } from '../connection/postgres-connection.ts';
import type { PostgresPromotionEntity } from '../entity/postgres-promotion.entity.ts';

@Injectable()
export class PostgresPromotionQuery {
  private readonly connection: Pool;

  constructor(postgresConfig: PostgresConfig) {
    this.connection = postgresConfig.conn(
      POSTGRES_DATABASE_NAMES.LIMITED_SLOTS,
    );
  }

  async insert(promotion: PostgresPromotionEntity): Promise<void> {
    await this.connection.query(
      `INSERT INTO promotions (
        uuid,
        capacity,
        starts_at,
        ends_at,
        created_at
      ) VALUES ($1, $2, $3, $4, $5)`,
      [
        promotion.uuid,
        promotion.capacity,
        promotion.starts_at,
        promotion.ends_at,
        promotion.created_at,
      ],
    );
  }
}
