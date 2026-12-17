import { describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import { POSTGRES_DATABASE_NAMES } from '../../../../../src/infrastructure/persistence/postgres/constants/postgres.constants.ts';
import type { PostgresConfig } from '../../../../../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';
import { PostgresClaimQuery } from '../../../../../src/infrastructure/persistence/postgres/query/postgres-claim.query.ts';

describe('Consultas PostgreSQL de reclamos', () => {
  it('usa la base configurada y parametriza las consultas de reclamos y promociones', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [], rowCount: 1 });
    const conn = vi.fn().mockReturnValue({ query });
    const config = { conn } as unknown as PostgresConfig;
    const claimQuery = new PostgresClaimQuery(config);
    const client = { query } as unknown as PoolClient;

    await claimQuery.find('claim-1');
    await claimQuery.lockPromotion(client, 'promotion-1');
    await claimQuery.currentTime(client);
    await claimQuery.insert(client, 'claim-1', 'promotion-1', 'user-1', 'PENDING');
    await claimQuery.isPromotionActive(client, 'promotion-1');
    await claimQuery.incrementOccupiedCount(client, 'promotion-1');

    expect(conn).toHaveBeenCalledWith(POSTGRES_DATABASE_NAMES.LIMITED_SLOTS);
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('FROM claims c JOIN promotions p'),
      ['claim-1'],
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('FOR UPDATE'),
      ['promotion-1'],
    );
    expect(query).toHaveBeenNthCalledWith(
      3,
      'SELECT clock_timestamp() AS now',
    );
    expect(query).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('ON CONFLICT (promotion_uuid, user_uuid) DO NOTHING'),
      ['claim-1', 'promotion-1', 'user-1', 'PENDING'],
    );
    expect(query).toHaveBeenNthCalledWith(
      5,
      expect.stringContaining('AS is_active'),
      ['promotion-1'],
    );
    expect(query).toHaveBeenNthCalledWith(
      6,
      expect.stringContaining('occupied_count = occupied_count + 1'),
      ['promotion-1'],
    );
  });
});
