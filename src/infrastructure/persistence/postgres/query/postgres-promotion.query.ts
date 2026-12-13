import { Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { POSTGRES_DATABASE_NAMES } from '../constants/postgres.constants.ts';
import { PostgresConfig } from '../connection/postgres-connection.ts';
import type { PostgresPromotionEntity } from '../entity/postgres-promotion.entity.ts';

export interface PostgresPromotionReportRow {
  promotion_uuid: string;
  confirmed: string;
  pending: string;
  waiting: string;
  failed: string;
  quarantined: string;
}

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

  findReport(promotionUuid: string) {
    return this.connection.query<PostgresPromotionReportRow>(
      `SELECT p.uuid AS promotion_uuid,
         COUNT(*) FILTER (WHERE c.status = 'CONFIRMED') AS confirmed,
         COUNT(*) FILTER (WHERE c.status = 'PENDING') AS pending,
         COUNT(*) FILTER (WHERE c.status = 'WAITING'
           AND p.ends_at > statement_timestamp()) AS waiting,
         COUNT(*) FILTER (WHERE c.status = 'FAILED'
           OR (c.status = 'WAITING' AND p.ends_at <= statement_timestamp())) AS failed,
         COUNT(*) FILTER (WHERE c.quarantine_until IS NOT NULL) AS quarantined
       FROM promotions p
       LEFT JOIN claims c ON c.promotion_uuid = p.uuid
       WHERE p.uuid = $1
       GROUP BY p.uuid`,
      [promotionUuid],
    );
  }
}
