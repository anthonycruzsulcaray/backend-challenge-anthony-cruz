import { Injectable } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { POSTGRES_DATABASE_NAMES } from '../constants/postgres.constants.ts';
import { PostgresConfig } from '../connection/postgres-connection.ts';
import type {
  PostgresClaimInsert,
  PostgresClaimRow,
  PostgresExistingClaimUserRow,
} from '../entity/postgres-claim.entity.ts';
import type {
  PostgresCurrentTimeRow,
  PostgresPromotionActiveRow,
  PostgresPromotionClaimRow,
} from '../entity/postgres-promotion.entity.ts';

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
    return client.query<PostgresCurrentTimeRow>('SELECT clock_timestamp() AS now');
  }

  findExistingUsers(
    client: PoolClient,
    promotionUuid: string,
    userUuids: string[],
  ) {
    return client.query<PostgresExistingClaimUserRow>(
      'SELECT user_uuid FROM claims WHERE promotion_uuid = $1 AND user_uuid = ANY($2::text[])',
      [promotionUuid, userUuids],
    );
  }

  insertMany(
    client: PoolClient,
    promotionUuid: string,
    claims: PostgresClaimInsert[],
  ) {
    return client.query<PostgresClaimRow>(
      `INSERT INTO claims (uuid, promotion_uuid, user_uuid, status, retry_at)
       SELECT input.uuid, p.uuid, input.user_uuid, input.status,
         CASE WHEN input.status = 'PENDING' THEN clock_timestamp() END
       FROM unnest($1::uuid[], $3::text[], $4::text[])
         WITH ORDINALITY AS input(uuid, user_uuid, status, position)
       CROSS JOIN promotions p WHERE p.uuid = $2
         AND p.starts_at <= clock_timestamp() AND p.ends_at > clock_timestamp()
       ORDER BY input.position
       ON CONFLICT (promotion_uuid, user_uuid) DO NOTHING
       RETURNING uuid, promotion_uuid, user_uuid, status, created_at`,
      [
        claims.map((claim) => claim.uuid),
        promotionUuid,
        claims.map((claim) => claim.userUuid),
        claims.map((claim) => claim.status),
      ],
    );
  }

  isPromotionActive(client: PoolClient, promotionUuid: string) {
    return client.query<PostgresPromotionActiveRow>(
      `SELECT starts_at <= clock_timestamp() AND ends_at > clock_timestamp() AS is_active
       FROM promotions WHERE uuid = $1`,
      [promotionUuid],
    );
  }

  incrementOccupiedCount(
    client: PoolClient,
    promotionUuid: string,
    count: number,
  ) {
    return client.query(
      'UPDATE promotions SET occupied_count = occupied_count + $2 WHERE uuid = $1',
      [promotionUuid, count],
    );
  }
}
