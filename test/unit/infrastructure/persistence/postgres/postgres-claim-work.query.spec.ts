import { describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import { POSTGRES_DATABASE_NAMES } from '../../../../../src/infrastructure/persistence/postgres/constants/postgres.constants.ts';
import type { PostgresConfig } from '../../../../../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';
import { PostgresClaimWorkQuery } from '../../../../../src/infrastructure/persistence/postgres/query/postgres-claim-work.query.ts';

describe('Consultas PostgreSQL del trabajo de reclamos', () => {
  it('parametriza todas las operaciones de reserva y mantenimiento', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [], rowCount: 1 });
    const conn = vi.fn().mockReturnValue({ query });
    const config = { conn } as unknown as PostgresConfig;
    const workQuery = new PostgresClaimWorkQuery(config);
    const client = { query } as unknown as PoolClient;

    await workQuery.reserve('lease-1');
    await workQuery.complete('claim-1', 'lease-1', 'FAILED', 600);
    await workQuery.retry('claim-1', 'lease-1');
    await workQuery.findPromotionForMaintenance(client);
    await workQuery.failExpiredWaitingClaims(client, 'promotion-1');
    await workQuery.findExpiredQuarantinedClaims(client, 'promotion-1');
    await workQuery.clearQuarantine(client, 'claim-1');
    await workQuery.reassignToNextWaitingClaim(client, 'promotion-1');
    await workQuery.decrementOccupiedCount(client, 'promotion-1');

    expect(conn).toHaveBeenCalledWith(POSTGRES_DATABASE_NAMES.LIMITED_SLOTS);
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('FOR UPDATE SKIP LOCKED'),
      ['lease-1'],
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("THEN clock_timestamp() + $4 * interval '1 second'"),
      ['claim-1', 'lease-1', 'FAILED', 600],
    );
    expect(query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('retry_at = clock_timestamp() + interval'),
      ['claim-1', 'lease-1'],
    );
    expect(query).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('FOR UPDATE OF p SKIP LOCKED'),
    );
    expect(query).toHaveBeenNthCalledWith(
      5,
      expect.stringContaining("status = 'WAITING'"),
      ['promotion-1'],
    );
    expect(query).toHaveBeenNthCalledWith(
      6,
      expect.stringContaining('ORDER BY quarantine_until, uuid'),
      ['promotion-1'],
    );
    expect(query).toHaveBeenNthCalledWith(7, expect.stringContaining('quarantine_until = NULL'), [
      'claim-1',
    ]);
    expect(query).toHaveBeenNthCalledWith(
      8,
      expect.stringContaining('ORDER BY c.queue_number'),
      ['promotion-1'],
    );
    expect(query).toHaveBeenNthCalledWith(
      9,
      expect.stringContaining('occupied_count = occupied_count - 1'),
      ['promotion-1'],
    );
  });
});
