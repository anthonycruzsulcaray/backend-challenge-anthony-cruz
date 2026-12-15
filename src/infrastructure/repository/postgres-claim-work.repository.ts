import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import type { ClaimWork } from '../../domain/claim/entity/claim-work.entity.ts';
import { ConfirmationStatus } from '../../domain/claim/entity/confirmation-status.entity.ts';
import type { ClaimWorkRepository } from '../../domain/claim/repository/claim-work.repository.ts';
import { POSTGRES_DATABASE_NAMES } from '../persistence/postgres/constants/postgres.constants.ts';
import { PostgresConfig } from '../persistence/postgres/connection/postgres-connection.ts';
import { PostgresClaimWorkQuery } from '../persistence/postgres/query/postgres-claim-work.query.ts';
import { PostgresTransactionQuery } from '../persistence/postgres/query/postgres-transaction.query.ts';

@Injectable()
export class PostgresClaimWorkRepository implements ClaimWorkRepository {
  private readonly connection: Pool;

  constructor(
    postgresConfig: PostgresConfig,
    private readonly claimWorkQuery: PostgresClaimWorkQuery,
    private readonly transactionQuery: PostgresTransactionQuery,
  ) {
    this.connection = postgresConfig.conn(
      POSTGRES_DATABASE_NAMES.LIMITED_SLOTS,
    );
  }

  async reserve(): Promise<ClaimWork | null> {
    const leaseToken = randomUUID();
    const result = await this.claimWorkQuery.reserve(leaseToken);
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    const claimWork: ClaimWork = {
      claimUuid: row.uuid,
      promotionUuid: row.promotion_uuid,
      userUuid: row.user_uuid,
      leaseToken,
    };
    return claimWork;
  }

  async complete(
    work: ClaimWork,
    status: ConfirmationStatus,
    quarantineSeconds: number,
  ): Promise<void> {
    await this.claimWorkQuery.complete(
      work.claimUuid,
      work.leaseToken,
      status === ConfirmationStatus.CONFIRMED ? 'CONFIRMED' : 'FAILED',
      quarantineSeconds,
    );
  }

  async retry(work: ClaimWork): Promise<void> {
    await this.claimWorkQuery.retry(work.claimUuid, work.leaseToken);
  }

  async maintain(): Promise<boolean> {
    const client = await this.connection.connect();
    try {
      await this.transactionQuery.begin(client);
      const promotions =
        await this.claimWorkQuery.findPromotionForMaintenance(client);
      if (promotions.rows.length === 0) {
        await this.transactionQuery.commit(client);
        return false;
      }

      const promotion = promotions.rows[0];
      await this.claimWorkQuery.failExpiredWaitingClaims(
        client,
        promotion.uuid,
      );
      const quarantined =
        await this.claimWorkQuery.findExpiredQuarantinedClaims(
          client,
          promotion.uuid,
        );
      for (const claim of quarantined.rows) {
        await this.claimWorkQuery.clearQuarantine(client, claim.uuid);
        const reassigned =
          await this.claimWorkQuery.reassignToNextWaitingClaim(
            client,
            promotion.uuid,
          );
        if (reassigned.rowCount === 0) {
          await this.claimWorkQuery.decrementOccupiedCount(
            client,
            promotion.uuid,
          );
        }
      }
      await this.transactionQuery.commit(client);
      return true;
    } catch (error) {
      await this.transactionQuery.rollback(client);
      throw error;
    } finally {
      client.release();
    }
  }
}
