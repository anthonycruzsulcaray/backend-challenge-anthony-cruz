import { describe, expect, it, vi } from 'vitest';
import type { PoolClient } from 'pg';
import { PostgresTransactionQuery } from '../../../../../src/infrastructure/persistence/postgres/query/postgres-transaction.query.ts';

describe('Consultas de transacción PostgreSQL', () => {
  it('ejecuta inicio, confirmación y reversión en el mismo cliente', async () => {
    const query = vi.fn().mockResolvedValue({});
    const client = { query } as unknown as PoolClient;
    const transactionQuery = new PostgresTransactionQuery();

    await transactionQuery.begin(client);
    await transactionQuery.commit(client);
    await transactionQuery.rollback(client);

    expect(query.mock.calls.map(([statement]) => statement)).toEqual([
      'BEGIN',
      'COMMIT',
      'ROLLBACK',
    ]);
  });
});
