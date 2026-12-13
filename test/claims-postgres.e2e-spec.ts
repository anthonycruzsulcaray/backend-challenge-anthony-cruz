import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ProcessClaimWorkUseCase } from '../src/application/use-cases/process-claim-work.use-case.ts';
import { PostgresConfig } from '../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';
import { PostgresClaimQuery } from '../src/infrastructure/persistence/postgres/query/postgres-claim.query.ts';
import { PostgresClaimWorkQuery } from '../src/infrastructure/persistence/postgres/query/postgres-claim-work.query.ts';
import { PostgresTransactionQuery } from '../src/infrastructure/persistence/postgres/query/postgres-transaction.query.ts';
import { PostgresClaimWorkRepository } from '../src/infrastructure/repository/postgres-claim-work.repository.ts';
import { PostgresClaimRepository } from '../src/infrastructure/repository/postgres-claim.repository.ts';
import { AppModule } from '../src/infrastructure/app.module.ts';
import { HttpConfirmationProvider } from '../src/infrastructure/provider/http-confirmation.provider.ts';

const port = process.env.CLAIMS_TEST_POSTGRES_PORT;
const user = process.env.CLAIMS_TEST_POSTGRES_USER ?? 'claimtest';
const password = process.env.CLAIMS_TEST_POSTGRES_PASSWORD ?? 'claimtest';

describe.skipIf(!port)('Reclamos y vencimiento con PostgreSQL (e2e)', () => {
  const schema = `claims_test_${randomUUID().replaceAll('-', '')}`;
  let admin: Pool;
  let postgres: PostgresConfig;
  let pool: Pool;
  let repository: PostgresClaimRepository;
  let work: PostgresClaimWorkRepository;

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
    pool = postgres.conn('limited_slots');
    await pool.query(
      await readFile('migrations/001_create_promotions.sql', 'utf8'),
    );
    await pool.query(
      await readFile('migrations/002_create_claims.sql', 'utf8'),
    );
    const transactionQuery = new PostgresTransactionQuery();
    repository = new PostgresClaimRepository(
      postgres,
      new PostgresClaimQuery(postgres),
      transactionQuery,
    );
    work = new PostgresClaimWorkRepository(
      postgres,
      new PostgresClaimWorkQuery(postgres),
      transactionQuery,
    );
  });

  afterAll(async () => {
    if (postgres) await postgres.onModuleDestroy();
    if (admin) {
      await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await admin.end();
    }
  });

  it('no sobreasigna cupos ante reclamos simultáneos y conserva la unicidad', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 3, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, index) =>
        repository.create(randomUUID(), promotionUuid, `person-${index}`),
      ),
    );
    expect(
      results.filter(
        (result) =>
          result.kind === 'created' && result.claim.status === 'PENDING',
      ),
    ).toHaveLength(3);
    expect(
      results.filter(
        (result) =>
          result.kind === 'created' && result.claim.status === 'WAITING',
      ),
    ).toHaveLength(37);
    expect(
      (await repository.create(randomUUID(), promotionUuid, 'person-0')).kind,
    ).toBe('duplicate');
    const promotion = await pool.query<{ occupied_count: string }>(
      'SELECT occupied_count FROM promotions WHERE uuid = $1',
      [promotionUuid],
    );
    expect(promotion.rows[0].occupied_count).toBe('3');
  });

  it('respeta FIFO y la cuarentena, falla la espera al vencer y permite confirmar lo pendiente', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const uuids = [randomUUID(), randomUUID(), randomUUID()];
    await repository.create(uuids[0], promotionUuid, 'first');
    await repository.create(uuids[1], promotionUuid, 'second');
    await repository.create(uuids[2], promotionUuid, 'third');

    // Los reclamos de la prueba de concurrencia no deben ocupar el trabajador.
    await pool.query(
      "UPDATE claims SET retry_at = clock_timestamp() + interval '1 hour' WHERE promotion_uuid <> $1 AND status = 'PENDING'",
      [promotionUuid],
    );
    const reject = new ProcessClaimWorkUseCase(
      work,
      { confirm: async () => 'REJECTED' },
      600,
    );
    await reject.execute();
    expect((await repository.find(uuids[0]))?.status).toBe('FAILED');
    expect((await repository.find(uuids[1]))?.status).toBe('WAITING');
    expect(await work.maintain()).toBe(false);

    await pool.query(
      "UPDATE claims SET quarantine_until = clock_timestamp() - interval '1 second' WHERE uuid = $1",
      [uuids[0]],
    );
    await work.maintain();
    expect((await repository.find(uuids[1]))?.status).toBe('PENDING');
    expect((await repository.find(uuids[2]))?.status).toBe('WAITING');

    await pool.query(
      "UPDATE promotions SET ends_at = clock_timestamp() - interval '1 second' WHERE uuid = $1",
      [promotionUuid],
    );
    expect((await repository.find(uuids[2]))?.status).toBe('FAILED');
    expect((await repository.find(uuids[1]))?.status).toBe('PENDING');
    await work.maintain();
    expect((await repository.find(uuids[2]))?.status).toBe('FAILED');
    expect(
      (await repository.create(randomUUID(), promotionUuid, 'late')).kind,
    ).toBe('promotion-not-active');

    const confirm = new ProcessClaimWorkUseCase(
      work,
      { confirm: async () => 'CONFIRMED' },
      600,
    );
    await confirm.execute();
    expect((await repository.find(uuids[1]))?.status).toBe('CONFIRMED');
  });

  it('no reasigna un cupo cuya cuarentena termina después del vencimiento', async () => {
    const promotionUuid = randomUUID();
    const rejectedUuid = randomUUID();
    const waitingUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    await repository.create(rejectedUuid, promotionUuid, 'rejected');
    await repository.create(waitingUuid, promotionUuid, 'waiting');
    const reserved = await work.reserve();
    expect(reserved?.claimUuid).toBe(rejectedUuid);
    if (!reserved) throw new Error('Expected reserved claim');
    await work.complete(reserved, 'REJECTED', 600);
    expect(
      (await repository.create(randomUUID(), promotionUuid, 'rejected')).kind,
    ).toBe('duplicate');
    await pool.query(
      "UPDATE promotions SET ends_at = clock_timestamp() - interval '1 second' WHERE uuid = $1",
      [promotionUuid],
    );
    await pool.query(
      "UPDATE claims SET quarantine_until = clock_timestamp() - interval '1 second' WHERE uuid = $1",
      [rejectedUuid],
    );
    await work.maintain();
    expect((await repository.find(waitingUuid))?.status).toBe('FAILED');
    const promotion = await pool.query<{ occupied_count: string }>(
      'SELECT occupied_count FROM promotions WHERE uuid = $1',
      [promotionUuid],
    );
    expect(promotion.rows[0].occupied_count).toBe('0');
    expect(await work.reserve()).toBeNull();
  });

  it('recupera un reclamo reservado por un proceso que dejó de responder', async () => {
    const promotionUuid = randomUUID();
    const claimUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    await repository.create(claimUuid, promotionUuid, 'recover');
    const first = await work.reserve();
    expect(first?.claimUuid).toBe(claimUuid);
    await pool.query(
      "UPDATE claims SET lease_until = clock_timestamp() - interval '1 second' WHERE uuid = $1",
      [claimUuid],
    );
    const recovered = await work.reserve();
    expect(recovered?.claimUuid).toBe(claimUuid);
    expect(recovered?.leaseToken).not.toBe(first?.leaseToken);
    if (!first || !recovered) throw new Error('Expected claim leases');
    await work.complete(first, 'CONFIRMED', 600);
    expect((await repository.find(claimUuid))?.status).toBe('PENDING');
    await work.complete(recovered, 'CONFIRMED', 600);
    expect((await repository.find(claimUuid))?.status).toBe('CONFIRMED');
  });

  it('procesa el flujo HTTP completo con PostgreSQL y un proveedor simulado', async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PostgresConfig)
      .useValue({ conn: () => pool })
      .overrideProvider(HttpConfirmationProvider)
      .useValue({ confirm: async () => 'CONFIRMED' })
      .compile();
    const app = module.createNestApplication();
    await app.init();
    try {
      await request(app.getHttpServer())
        .post('/promotions/identificador/claims')
        .send({ user_uuid: 'http-user' })
        .expect(400);
      await request(app.getHttpServer())
        .get('/claims/identificador')
        .expect(400);

      const response = await request(app.getHttpServer())
        .post('/promotions')
        .send({
          capacity: 1,
          starts_at: new Date(Date.now() - 60_000).toISOString(),
          ends_at: new Date(Date.now() + 60_000).toISOString(),
        })
        .expect(201);
      const created = await request(app.getHttpServer())
        .post(
          `/promotions/${response.body.promotionUuid}/claims`,
        )
        .send({ user_uuid: 'http-user' })
        .expect(201);
      expect(created.body.status).toBe('PENDING');

      let status = 'PENDING';
      for (let attempt = 0; attempt < 30 && status === 'PENDING'; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const found = await request(app.getHttpServer())
          .get(`/claims/${created.body.claimUuid}`)
          .expect(200);
        status = found.body.status;
      }
      expect(status).toBe('CONFIRMED');
    } finally {
      await app.close();
    }
  }, 15_000);

  it.skipIf(!process.env.CLAIMS_TEST_PROVIDER_URL)(
    'confirma o rechaza un reclamo con el proveedor local real',
    async () => {
      const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(PostgresConfig)
        .useValue({ conn: () => pool })
        .overrideProvider(ConfigService)
        .useValue(
          new ConfigService({
            quarantineSeconds: 600,
            confirmationProvider: {
              url: process.env.CLAIMS_TEST_PROVIDER_URL,
              timeoutMs: 15000,
            },
          }),
        )
        .compile();
      const app = module.createNestApplication();
      await app.init();
      try {
        const promotion = await request(app.getHttpServer())
          .post('/promotions')
          .send({
            capacity: 1,
            starts_at: new Date(Date.now() - 60_000).toISOString(),
            ends_at: new Date(Date.now() + 120_000).toISOString(),
          })
          .expect(201);
        const created = await request(app.getHttpServer())
          .post(`/promotions/${promotion.body.promotionUuid}/claims`)
          .send({ user_uuid: 'provider-integration-user' })
          .expect(201);
        let status = 'PENDING';
        for (
          let attempt = 0;
          attempt < 120 && status === 'PENDING';
          attempt++
        ) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          const found = await request(app.getHttpServer())
            .get(`/claims/${created.body.claimUuid}`)
            .expect(200);
          status = found.body.status;
        }
        expect(['CONFIRMED', 'FAILED']).toContain(status);
      } finally {
        await app.close();
      }
    },
    70_000,
  );
});
