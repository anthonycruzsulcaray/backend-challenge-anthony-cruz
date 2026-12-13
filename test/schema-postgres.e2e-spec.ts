import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresConfig } from '../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';
import { PostgresClaimQuery } from '../src/infrastructure/persistence/postgres/query/postgres-claim.query.ts';
import { PostgresTransactionQuery } from '../src/infrastructure/persistence/postgres/query/postgres-transaction.query.ts';
import { PostgresClaimRepository } from '../src/infrastructure/repository/postgres-claim.repository.ts';

const port = process.env.CLAIMS_TEST_POSTGRES_PORT;
const user = process.env.CLAIMS_TEST_POSTGRES_USER ?? 'claimtest';
const password = process.env.CLAIMS_TEST_POSTGRES_PASSWORD ?? 'claimtest';

describe.skipIf(!port)('Esquema PostgreSQL por tabla', () => {
  const schema = `schema_test_${randomUUID().replaceAll('-', '')}`;
  let admin: Pool;
  let postgres: PostgresConfig;
  let repository: PostgresClaimRepository;

  beforeAll(async () => {
    const config = {
      host: '127.0.0.1',
      port: Number(port),
      user,
      password,
      database: 'limited_slots',
      max: 10,
    };
    admin = new Pool(config);
    await admin.query(`CREATE SCHEMA "${schema}"`);
    postgres = new PostgresConfig(
      new ConfigService({
        postgresParameters: { ...config, options: `-c search_path=${schema}` },
      }),
    );
    const pool = postgres.conn('limited_slots');
    await pool.query(
      await readFile('migrations/001_create_promotions.sql', 'utf8'),
    );
    await pool.query(
      await readFile('migrations/002_create_claims.sql', 'utf8'),
    );
    repository = new PostgresClaimRepository(
      postgres,
      new PostgresClaimQuery(postgres),
      new PostgresTransactionQuery(),
    );
  });

  afterAll(async () => {
    if (postgres) await postgres.onApplicationShutdown();
    if (admin) {
      await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await admin.end();
    }
  });

  it('crea las tablas con las columnas finales y asigna cupos sin exceder la capacidad', async () => {
    const promotion_uuid = randomUUID();
    const pool = postgres.conn('limited_slots');
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotion_uuid],
    );

    const results = await Promise.all(
      ['person-1', 'person-2'].map((user_uuid) =>
        repository.create(randomUUID(), promotion_uuid, user_uuid),
      ),
    );
    expect(results.map((result) => result.kind)).toEqual([
      'created',
      'created',
    ]);
    expect(
      results
        .filter((result) => result.kind === 'created')
        .map((result) => result.claim.status)
        .sort(),
    ).toEqual(['PENDING', 'WAITING']);
    const duplicate = await repository.create(
      randomUUID(),
      promotion_uuid,
      'person-1',
    );
    expect(duplicate.kind).toBe('duplicate');
  });
});
