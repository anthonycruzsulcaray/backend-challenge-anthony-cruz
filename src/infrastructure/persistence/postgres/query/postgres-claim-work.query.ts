import { Injectable } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { POSTGRES_DATABASE_NAMES } from '../constants/postgres.constants.ts';
import { PostgresConfig } from '../connection/postgres-connection.ts';
import type {
  PostgresPromotionMaintenanceRow,
  PostgresQuarantinedClaimRow,
  PostgresReservedClaimRow,
} from '../entity/postgres-claim-work.entity.ts';

export type {
  PostgresPromotionMaintenanceRow,
  PostgresQuarantinedClaimRow,
  PostgresReservedClaimRow,
} from '../entity/postgres-claim-work.entity.ts';

@Injectable()
export class PostgresClaimWorkQuery {
  private readonly connection: Pool;

  constructor(postgresConfig: PostgresConfig) {
    this.connection = postgresConfig.conn(
      POSTGRES_DATABASE_NAMES.LIMITED_SLOTS,
    );
  }

  reserve(leaseToken: string) {
    return this.connection.query<PostgresReservedClaimRow>(
      `UPDATE claims SET lease_token = $1, lease_until = clock_timestamp() + interval '1 minute'
       WHERE uuid = (
         SELECT uuid FROM claims
         WHERE status = 'PENDING' AND retry_at <= statement_timestamp()
           AND (lease_until IS NULL OR lease_until <= statement_timestamp())
         ORDER BY retry_at, uuid
         FOR UPDATE SKIP LOCKED LIMIT 1
       )
       RETURNING uuid, promotion_uuid, user_uuid`,
      [leaseToken],
    );
  }

  complete(
    claimUuid: string,
    leaseToken: string,
    status: 'CONFIRMED' | 'FAILED',
    quarantineSeconds: number,
  ) {
    return this.connection.query(
      `UPDATE claims SET status = $3, updated_at = clock_timestamp(),
         quarantine_until = CASE WHEN $3 = 'FAILED'
           THEN clock_timestamp() + $4 * interval '1 second' ELSE NULL END,
         retry_at = NULL, lease_token = NULL, lease_until = NULL
       WHERE uuid = $1 AND lease_token = $2 AND status = 'PENDING'`,
      [claimUuid, leaseToken, status, quarantineSeconds],
    );
  }

  retry(claimUuid: string, leaseToken: string) {
    return this.connection.query(
      `UPDATE claims SET retry_at = clock_timestamp() + interval '5 seconds',
         updated_at = clock_timestamp(), lease_token = NULL, lease_until = NULL
       WHERE uuid = $1 AND lease_token = $2 AND status = 'PENDING'`,
      [claimUuid, leaseToken],
    );
  }

  findPromotionForMaintenance(client: PoolClient) {
    return client.query<PostgresPromotionMaintenanceRow>(
      `SELECT p.uuid
       FROM promotions p
       WHERE (p.ends_at <= statement_timestamp() AND EXISTS (
         SELECT 1 FROM claims c WHERE c.promotion_uuid = p.uuid AND c.status = 'WAITING'
       )) OR EXISTS (
         SELECT 1 FROM claims c WHERE c.promotion_uuid = p.uuid
           AND c.quarantine_until <= statement_timestamp()
       )
       ORDER BY p.ends_at, p.uuid
       FOR UPDATE OF p SKIP LOCKED LIMIT 1`,
    );
  }

  failExpiredWaitingClaims(client: PoolClient, promotionUuid: string) {
    return client.query(
      `UPDATE claims SET status = 'FAILED', updated_at = clock_timestamp()
       WHERE uuid IN (
         SELECT c.uuid FROM claims c JOIN promotions p ON p.uuid = c.promotion_uuid
         WHERE c.promotion_uuid = $1 AND c.status = 'WAITING' AND p.ends_at <= clock_timestamp()
         ORDER BY c.queue_number LIMIT 100
       )`,
      [promotionUuid],
    );
  }

  findExpiredQuarantinedClaims(client: PoolClient, promotionUuid: string) {
    return client.query<PostgresQuarantinedClaimRow>(
      `SELECT uuid FROM claims
       WHERE promotion_uuid = $1 AND quarantine_until <= statement_timestamp()
       ORDER BY quarantine_until, uuid LIMIT 100 FOR UPDATE`,
      [promotionUuid],
    );
  }

  clearQuarantine(client: PoolClient, claimUuid: string) {
    return client.query(
      'UPDATE claims SET quarantine_until = NULL, updated_at = clock_timestamp() WHERE uuid = $1',
      [claimUuid],
    );
  }

  reassignToNextWaitingClaim(client: PoolClient, promotionUuid: string) {
    return client.query(
      `UPDATE claims SET status = 'PENDING', retry_at = clock_timestamp(), updated_at = clock_timestamp()
       WHERE uuid = (
         SELECT c.uuid FROM claims c JOIN promotions p ON p.uuid = c.promotion_uuid
         WHERE c.promotion_uuid = $1 AND c.status = 'WAITING'
           AND p.starts_at <= clock_timestamp() AND p.ends_at > clock_timestamp()
         ORDER BY c.queue_number LIMIT 1 FOR UPDATE OF c
       )`,
      [promotionUuid],
    );
  }

  decrementOccupiedCount(client: PoolClient, promotionUuid: string) {
    return client.query(
      'UPDATE promotions SET occupied_count = occupied_count - 1 WHERE uuid = $1',
      [promotionUuid],
    );
  }
}
