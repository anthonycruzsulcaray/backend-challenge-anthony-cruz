import {
  Injectable,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Pool } from 'pg';
import { Claim } from '../../domain/claim/entity/claim.entity.ts';
import type { CreateClaimResult } from '../../domain/claim/entity/create-claim-result.entity.ts';
import type { ClaimRepository } from '../../domain/claim/repository/claim.repository.ts';
import { POSTGRES_DATABASE_NAMES } from '../persistence/postgres/constants/postgres.constants.ts';
import { PostgresConfig } from '../persistence/postgres/connection/postgres-connection.ts';
import type { PostgresClaimInsert } from '../persistence/postgres/entity/postgres-claim.entity.ts';
import { PostgresClaimQuery } from '../persistence/postgres/query/postgres-claim.query.ts';
import { PostgresTransactionQuery } from '../persistence/postgres/query/postgres-transaction.query.ts';

interface PendingClaim {
  uuid: string;
  userUuid: string;
  resolve: (result: CreateClaimResult) => void;
  reject: (error: unknown) => void;
}

interface ClaimQueue {
  pending: PendingClaim[];
  outstanding: number;
  timer?: NodeJS.Timeout;
  processing?: Promise<void>;
}

const CLAIM_BATCH_DELAY_MS = 25;
const CLAIM_BATCH_SIZE = 100;
const MAX_OUTSTANDING_CLAIMS_PER_PROMOTION = 1000;
const MAX_OUTSTANDING_CLAIMS = 10000;

@Injectable()
export class PostgresClaimRepository
  implements ClaimRepository, OnModuleDestroy
{
  private readonly connection: Pool;
  private readonly queues = new Map<string, ClaimQueue>();
  private outstandingClaims = 0;
  private isClosing = false;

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
    if (!row) {
      return null;
    }

    const claimProperties = {
      uuid: row.uuid,
      promotionUuid: row.promotion_uuid,
      userUuid: row.user_uuid,
      status: row.status,
      createdAt: row.created_at,
    };
    return Claim.create(claimProperties);
  }

  create(
    uuid: string,
    promotionUuid: string,
    userUuid: string,
  ): Promise<CreateClaimResult> {
    if (this.isClosing) {
      return Promise.reject(
        this.unavailable(
          'No se pueden registrar reclamos durante el cierre de la aplicación.',
        ),
      );
    }

    const queueKey = promotionUuid.toLowerCase();
    const currentQueue = this.queues.get(queueKey);
    if (
      this.outstandingClaims >= MAX_OUTSTANDING_CLAIMS ||
      (currentQueue?.outstanding ?? 0) >= MAX_OUTSTANDING_CLAIMS_PER_PROMOTION
    ) {
      return Promise.reject(
        this.unavailable(
          'El servicio de reclamos está saturado. Inténtalo de nuevo más tarde.',
        ),
      );
    }

    return new Promise((resolve, reject) => {
      let queue = currentQueue;
      if (!queue) {
        queue = { pending: [], outstanding: 0 };
        this.queues.set(queueKey, queue);
      }
      queue.outstanding++;
      this.outstandingClaims++;
      queue.pending.push({ uuid, userUuid, resolve, reject });
      if (!queue.processing && !queue.timer) {
        const scheduledQueue = queue;
        queue.timer = setTimeout(
          () => this.startProcessing(queueKey, scheduledQueue),
          CLAIM_BATCH_DELAY_MS,
        );
      }
      if (!queue.processing && queue.pending.length >= CLAIM_BATCH_SIZE) {
        void this.startProcessing(queueKey, queue);
      }
    });
  }

  async onModuleDestroy(): Promise<void> {
    this.isClosing = true;
    await Promise.all(
      Array.from(this.queues, ([promotionUuid, queue]) =>
        this.startProcessing(promotionUuid, queue),
      ),
    );
  }

  private startProcessing(
    promotionUuid: string,
    queue: ClaimQueue,
  ): Promise<void> {
    if (queue.timer) {
      clearTimeout(queue.timer);
      queue.timer = undefined;
    }
    if (!queue.processing) {
      queue.processing = this.processQueue(promotionUuid, queue);
    }
    return queue.processing;
  }

  private async processQueue(
    promotionUuid: string,
    queue: ClaimQueue,
  ): Promise<void> {
    while (queue.pending.length > 0) {
      const batch = queue.pending.splice(0, CLAIM_BATCH_SIZE);
      try {
        const results = await this.createBatch(promotionUuid, batch);
        batch.forEach((claim, index) => claim.resolve(results[index]));
      } catch (error) {
        if (batch.length > 1 && this.isIndividualDataError(error)) {
          for (const claim of batch) {
            try {
              const results = await this.createBatch(promotionUuid, [claim]);
              claim.resolve(results[0]);
            } catch (individualError) {
              claim.reject(individualError);
            }
          }
        } else {
          batch.forEach((claim) => claim.reject(error));
        }
      } finally {
        queue.outstanding -= batch.length;
        this.outstandingClaims -= batch.length;
      }
      if (
        queue.pending.length > 0 &&
        queue.pending.length < CLAIM_BATCH_SIZE &&
        !this.isClosing
      ) {
        await new Promise<void>((resolve) =>
          setTimeout(resolve, CLAIM_BATCH_DELAY_MS),
        );
      }
    }
    this.queues.delete(promotionUuid);
  }

  private unavailable(message: string): ServiceUnavailableException {
    return new ServiceUnavailableException({
      statusCode: 503,
      message,
      error: 'Servicio no disponible',
    });
  }

  private isIndividualDataError(error: unknown): boolean {
    if (typeof error !== 'object' || error === null || !('code' in error)) {
      return false;
    }
    return typeof error.code === 'string' && /^(22|23)/.test(error.code);
  }

  private async createBatch(
    promotionUuid: string,
    batch: PendingClaim[],
  ): Promise<CreateClaimResult[]> {
    const client = await this.connection.connect();
    try {
      await this.transactionQuery.begin(client);
      const promotion = await this.claimQuery.lockPromotion(
        client,
        promotionUuid,
      );
      if (promotion.rows.length === 0) {
        await this.transactionQuery.rollback(client);
        return batch.map(() => ({ kind: 'promotion-not-found' }));
      }

      const now = await this.claimQuery.currentTime(client);
      const currentTime = now.rows[0].now;
      const promotionRow = promotion.rows[0];
      if (
        currentTime < promotionRow.starts_at ||
        currentTime >= promotionRow.ends_at
      ) {
        await this.transactionQuery.rollback(client);
        return batch.map(() => ({ kind: 'promotion-not-active' }));
      }

      const existing = await this.claimQuery.findExistingUsers(
        client,
        promotionUuid,
        batch.map((claim) => claim.userUuid),
      );
      const seenUsers = new Set(existing.rows.map((row) => row.user_uuid));
      const inserts: PostgresClaimInsert[] = [];
      const duplicates = new Set<PendingClaim>();
      let available =
        BigInt(promotionRow.capacity) - BigInt(promotionRow.occupied_count);

      for (const claim of batch) {
        if (seenUsers.has(claim.userUuid)) {
          duplicates.add(claim);
          continue;
        }
        seenUsers.add(claim.userUuid);
        const status = available > 0n ? 'PENDING' : 'WAITING';
        if (status === 'PENDING') available--;
        inserts.push({ uuid: claim.uuid, userUuid: claim.userUuid, status });
      }

      const inserted =
        inserts.length > 0
          ? await this.claimQuery.insertMany(client, promotionUuid, inserts)
          : null;
      const insertedRows = inserted?.rows ?? [];
      let isActive = true;
      if (duplicates.size > 0 || insertedRows.length !== inserts.length) {
        const active = await this.claimQuery.isPromotionActive(
          client,
          promotionUuid,
        );
        isActive = active.rows[0].is_active;
      }
      if (isActive && insertedRows.length !== inserts.length) {
        throw new Error(
          'No se pudieron registrar todos los reclamos del lote.',
        );
      }
      const pendingCount = insertedRows.filter(
        (claim) => claim.status === 'PENDING',
      ).length;
      if (pendingCount > 0) {
        await this.claimQuery.incrementOccupiedCount(
          client,
          promotionUuid,
          pendingCount,
        );
      }
      await this.transactionQuery.commit(client);
      const claimsByUuid = new Map(
        insertedRows.map((claim) => [claim.uuid, claim]),
      );
      return batch.map((pending): CreateClaimResult => {
        if (duplicates.has(pending)) {
          return { kind: isActive ? 'duplicate' : 'promotion-not-active' };
        }
        const claim = claimsByUuid.get(pending.uuid);
        if (!claim) {
          return { kind: 'promotion-not-active' };
        }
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
      });
    } catch (error) {
      await this.transactionQuery.rollback(client);
      throw error;
    } finally {
      client.release();
    }
  }
}
