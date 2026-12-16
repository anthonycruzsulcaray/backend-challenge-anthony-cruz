import { Injectable } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import type { Claim } from '../../../../domain/claim/entity/claim.entity.ts';
import { POSTGRES_DATABASE_NAMES } from '../constants/postgres.constants.ts';
import { PostgresConfig } from '../connection/postgres-connection.ts';
import type {
  PostgresClaimRow,
  PostgresCurrentTimeRow,
  PostgresPromotionActiveRow,
  PostgresPromotionClaimRow,
} from '../entity/postgres-claim.entity.ts';

export type {
  PostgresClaimRow,
  PostgresPromotionClaimRow,
} from '../entity/postgres-claim.entity.ts';

@Injectable()
export class PostgresClaimQuery {
  private readonly connection: Pool;

  constructor(postgresConfig: PostgresConfig) {
    this.connection = postgresConfig.conn(
      POSTGRES_DATABASE_NAMES.LIMITED_SLOTS,
    );
  }

  find(uuid: string) {
    return this.connection.query<PostgresClaimRow>(
      `SELECT c.uuid, c.promotion_uuid, c.user_uuid,
         CASE WHEN c.status = 'WAITING' AND p.ends_at <= clock_timestamp()
           THEN 'FAILED' ELSE c.status END AS status,
         c.created_at
       FROM claims c JOIN promotions p ON p.uuid = c.promotion_uuid
       WHERE c.uuid = $1`,
      [uuid],
    );
  }

  lockPromotion(client: PoolClient, promotionUuid: string) {
    return client.query<PostgresPromotionClaimRow>(
      'SELECT capacity, occupied_count, starts_at, ends_at FROM promotions WHERE uuid = $1 FOR UPDATE',
      [promotionUuid],
    );
  }

  currentTime(client: PoolClient) {
    return client.query<PostgresCurrentTimeRow>(
      'SELECT clock_timestamp() AS now',
    );
  }

  insert(
    client: PoolClient,
    uuid: string,
    promotionUuid: string,
    userUuid: string,
    status: Claim['status'],
  ) {
    return client.query<PostgresClaimRow>(
      `INSERT INTO claims (uuid, promotion_uuid, user_uuid, status, retry_at)
       SELECT $1, p.uuid, $3, $4, CASE WHEN $4 = 'PENDING' THEN clock_timestamp() END
       FROM promotions p WHERE p.uuid = $2
         AND p.starts_at <= clock_timestamp() AND p.ends_at > clock_timestamp()
       ON CONFLICT (promotion_uuid, user_uuid) DO NOTHING
       RETURNING uuid, promotion_uuid, user_uuid, status, created_at`,
      [uuid, promotionUuid, userUuid, status],
    );
  }

  isPromotionActive(client: PoolClient, promotionUuid: string) {
    return client.query<PostgresPromotionActiveRow>(
      `SELECT starts_at <= clock_timestamp() AND ends_at > clock_timestamp() AS is_active
       FROM promotions WHERE uuid = $1`,
      [promotionUuid],
    );
  }

  incrementOccupiedCount(client: PoolClient, promotionUuid: string) {
    return client.query(
      'UPDATE promotions SET occupied_count = occupied_count + 1 WHERE uuid = $1',
      [promotionUuid],
    );
  }
}
