import { Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { Claim } from '../../domain/claim/entity/claim.entity.ts';
import type { CreateClaimResult } from '../../domain/claim/entity/create-claim-result.entity.ts';
import type { ClaimRepository } from '../../domain/claim/repository/claim.repository.ts';
import { POSTGRES_DATABASE_NAMES } from '../persistence/postgres/constants/postgres.constants.ts';
import { PostgresConfig } from '../persistence/postgres/connection/postgres-connection.ts';
import { PostgresClaimQuery } from '../persistence/postgres/query/postgres-claim.query.ts';
import { PostgresTransactionQuery } from '../persistence/postgres/query/postgres-transaction.query.ts';

@Injectable()
export class PostgresClaimRepository implements ClaimRepository {
  private readonly connection: Pool;

  constructor(
    postgresConfig: PostgresConfig,
    private readonly claimQuery: PostgresClaimQuery,
    private readonly transactionQuery: PostgresTransactionQuery,
  ) {
    this.connection = postgresConfig.conn(
      POSTGRES_DATABASE_NAMES.LIMITED_SLOTS,
    );
  }

  async find(uuid: string): Promise<Claim | null> {
    const result = await this.claimQuery.find(uuid);
    const row = result.rows[0];
    return row
      ? Claim.create({
          uuid: row.uuid,
          promotionUuid: row.promotion_uuid,
          userUuid: row.user_uuid,
          status: row.status,
          createdAt: row.created_at,
        })
      : null;
  }

  async create(
    uuid: string,
    promotionUuid: string,
    userUuid: string,
  ): Promise<CreateClaimResult> {
    const client = await this.connection.connect();
    try {
      await this.transactionQuery.begin(client);
      const promotion = await this.claimQuery.lockPromotion(
        client,
        promotionUuid,
      );
      if (promotion.rows.length === 0) {
        await this.transactionQuery.rollback(client);
        return { kind: 'promotion-not-found' };
      }

      const now = await this.claimQuery.currentTime(client);
      const currentTime = now.rows[0].now;
      const promotionRow = promotion.rows[0];
      if (
        currentTime < promotionRow.starts_at ||
        currentTime >= promotionRow.ends_at
      ) {
        await this.transactionQuery.rollback(client);
        return { kind: 'promotion-not-active' };
      }

      const available =
        BigInt(promotionRow.occupied_count) < BigInt(promotionRow.capacity);
      const status: Claim['status'] = available ? 'PENDING' : 'WAITING';
      const inserted = await this.claimQuery.insert(
        client,
        uuid,
        promotionUuid,
        userUuid,
        status,
      );
      if (inserted.rows.length === 0) {
        const active = await this.claimQuery.isPromotionActive(
          client,
          promotionUuid,
        );
        await this.transactionQuery.rollback(client);
        return {
          kind: active.rows[0].is_active ? 'duplicate' : 'promotion-not-active',
        };
      }
      if (available) {
        await this.claimQuery.incrementOccupiedCount(client, promotionUuid);
      }
      await this.transactionQuery.commit(client);
      const claim = inserted.rows[0];
      return {
        kind: 'created',
        claim: Claim.create({
          uuid: claim.uuid,
          promotionUuid: claim.promotion_uuid,
          userUuid: claim.user_uuid,
          status: claim.status,
          createdAt: claim.created_at,
        }),
      };
    } catch (error) {
      await this.transactionQuery.rollback(client);
      throw error;
    } finally {
      client.release();
    }
  }
}
