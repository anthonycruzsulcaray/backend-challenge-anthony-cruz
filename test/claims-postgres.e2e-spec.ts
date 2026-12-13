import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProcessClaimWorkUseCase } from '../src/application/use-cases/process-claim-work.use-case.ts';
import { PostgresConfig } from '../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';
import { PostgresClaimQuery } from '../src/infrastructure/persistence/postgres/query/postgres-claim.query.ts';
import { PostgresClaimWorkQuery } from '../src/infrastructure/persistence/postgres/query/postgres-claim-work.query.ts';
import { PostgresTransactionQuery } from '../src/infrastructure/persistence/postgres/query/postgres-transaction.query.ts';
import { PostgresClaimWorkRepository } from '../src/infrastructure/repository/postgres-claim-work.repository.ts';
import { PostgresClaimRepository } from '../src/infrastructure/repository/postgres-claim.repository.ts';
import { AppModule } from '../src/infrastructure/app.module.ts';
import { HttpConfirmationProvider } from '../src/infrastructure/provider/http-confirmation.provider.ts';
import { ClaimWorker } from '../src/infrastructure/provider/claim-worker.ts';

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

  beforeEach(async () => {
    await pool.query('TRUNCATE claims, promotions RESTART IDENTITY');
  });

  afterAll(async () => {
    if (postgres) await postgres.onApplicationShutdown();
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

  it('agrupa reclamos simultáneos sin alterar duplicados, capacidad ni orden FIFO', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 2, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    await repository.create(randomUUID(), promotionUuid, 'existing');
    const users = ['existing', 'first', 'first', 'waiting-1', 'waiting-2'];
    const results = await Promise.all(
      users.map((userUuid) => repository.create(randomUUID(), promotionUuid, userUuid)),
    );
    expect(results.map((result) => result.kind)).toEqual([
      'duplicate', 'created', 'duplicate', 'created', 'created',
    ]);
    expect(results.filter((result) => result.kind === 'created').map((result) =>
      result.kind === 'created' ? result.claim.status : null,
    )).toEqual(['PENDING', 'WAITING', 'WAITING']);
    const claims = await pool.query<{ user_uuid: string; status: string }>(
      'SELECT user_uuid, status FROM claims WHERE promotion_uuid = $1 ORDER BY queue_number',
      [promotionUuid],
    );
    expect(claims.rows).toEqual([
      { user_uuid: 'existing', status: 'PENDING' },
      { user_uuid: 'first', status: 'PENDING' },
      { user_uuid: 'waiting-1', status: 'WAITING' },
      { user_uuid: 'waiting-2', status: 'WAITING' },
    ]);
  });

  it('mantiene la capacidad cuando dos instancias procesan lotes simultáneos', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 3, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const secondRepository = new PostgresClaimRepository(
      postgres, new PostgresClaimQuery(postgres), new PostgresTransactionQuery(),
    );
    const results = await Promise.all(
      Array.from({ length: 240 }, (_, index) =>
        (index % 2 === 0 ? repository : secondRepository).create(
          randomUUID(), promotionUuid, `multiple-${index}`,
        ),
      ),
    );
    expect(results.filter((result) =>
      result.kind === 'created' && result.claim.status === 'PENDING',
    )).toHaveLength(3);
    expect(results.filter((result) =>
      result.kind === 'created' && result.claim.status === 'WAITING',
    )).toHaveLength(237);
    const promotion = await pool.query<{ occupied_count: string }>(
      'SELECT occupied_count FROM promotions WHERE uuid = $1', [promotionUuid],
    );
    expect(promotion.rows[0].occupied_count).toBe('3');
  });

  it('conserva FIFO cuando una cola supera el tamaño máximo del lote', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const users = Array.from({ length: 205 }, (_, index) => `ordered-${index}`);
    const results = await Promise.all(
      users.map((userUuid) => repository.create(randomUUID(), promotionUuid, userUuid)),
    );
    expect(results.every((result) => result.kind === 'created')).toBe(true);
    const claims = await pool.query<{ user_uuid: string; status: string }>(
      'SELECT user_uuid, status FROM claims WHERE promotion_uuid = $1 ORDER BY queue_number',
      [promotionUuid],
    );
    expect(claims.rows.map((claim) => claim.user_uuid)).toEqual(users);
    expect(claims.rows[0].status).toBe('PENDING');
    expect(claims.rows.slice(1).every((claim) => claim.status === 'WAITING')).toBe(true);
  });

  it('limita los reclamos pendientes por promoción y vuelve a admitirlos al vaciarse', async () => {
    const promotionUuid = 'abcdefab-cdef-4abc-8def-abcdefabcdef';
    const pending = Array.from({ length: 1000 }, (_, index) =>
      repository.create(randomUUID(), promotionUuid, `queued-${index}`),
    );
    await expect(repository.create(randomUUID(), promotionUuid.toUpperCase(), 'overflow'))
      .rejects.toMatchObject({ status: 503 });
    expect((await Promise.all(pending)).every((result) =>
      result.kind === 'promotion-not-found',
    )).toBe(true);
    expect((await repository.create(randomUUID(), promotionUuid, 'retry')).kind)
      .toBe('promotion-not-found');
  });

  it('limita el total de reclamos pendientes entre promociones', async () => {
    const promotionUuids = Array.from({ length: 10 }, () => randomUUID());
    const pending = Array.from({ length: 10000 }, (_, index) =>
      repository.create(
        randomUUID(), promotionUuids[Math.floor(index / 1000)], `queued-${index}`,
      ),
    );
    await expect(repository.create(randomUUID(), randomUUID(), 'overflow'))
      .rejects.toMatchObject({ status: 503 });
    expect((await Promise.all(pending)).every((result) =>
      result.kind === 'promotion-not-found',
    )).toBe(true);
    expect((await repository.create(randomUUID(), randomUUID(), 'retry')).kind)
      .toBe('promotion-not-found');
  }, 20000);

  it('responde HTTP 503 en español cuando la cola de la promoción está saturada', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PostgresConfig)
      .useValue({ conn: () => pool })
      .overrideProvider(ClaimWorker)
      .useValue({})
      .compile();
    const app = module.createNestApplication();
    await app.init();
    const client = await pool.connect();
    let pending: Promise<unknown>[] = [];
    try {
      await client.query('BEGIN');
      await client.query('SELECT uuid FROM promotions WHERE uuid = $1 FOR UPDATE', [
        promotionUuid,
      ]);
      const appRepository = app.get(PostgresClaimRepository);
      pending = Array.from({ length: 1000 }, (_, index) =>
        appRepository.create(randomUUID(), promotionUuid, `http-queued-${index}`),
      );
      await request(app.getHttpServer())
        .post(`/promotions/${promotionUuid}/claims`)
        .send({ user_uuid: 'overflow' })
        .expect(503)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            statusCode: 503,
            message: 'El servicio de reclamos está saturado. Inténtalo de nuevo más tarde.',
            error: 'Servicio no disponible',
          });
        });
    } finally {
      await client.query('ROLLBACK');
      client.release();
      await Promise.all(pending);
      await app.close();
    }
  }, 20000);

  it('aísla un error de datos sin descartar los demás reclamos del lote', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 2, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const results = await Promise.allSettled([
      repository.create(randomUUID(), promotionUuid, 'invalid\u0000user'),
      repository.create(randomUUID(), promotionUuid, 'valid-user'),
    ]);
    expect(results[0].status).toBe('rejected');
    expect(results[1].status).toBe('fulfilled');
    if (results[1].status !== 'fulfilled') throw new Error('No se creó el reclamo válido.');
    expect(results[1].value.kind).toBe('created');
    const claims = await pool.query<{ user_uuid: string }>(
      'SELECT user_uuid FROM claims WHERE promotion_uuid = $1', [promotionUuid],
    );
    expect(claims.rows).toEqual([{ user_uuid: 'valid-user' }]);
  });

  it('no confirma ningún reclamo cuando falla el commit del lote', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 2, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const transaction = new PostgresTransactionQuery();
    vi.spyOn(transaction, 'commit').mockRejectedValueOnce(new Error('Error de prueba'));
    const failingRepository = new PostgresClaimRepository(
      postgres, new PostgresClaimQuery(postgres), transaction,
    );
    const results = await Promise.allSettled([
      failingRepository.create(randomUUID(), promotionUuid, 'first'),
      failingRepository.create(randomUUID(), promotionUuid, 'second'),
    ]);
    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected']);
    const state = await pool.query<{ occupied_count: string; claims: string }>(
      `SELECT occupied_count,
         (SELECT count(*) FROM claims WHERE promotion_uuid = $1) AS claims
       FROM promotions WHERE uuid = $1`,
      [promotionUuid],
    );
    expect(state.rows[0]).toEqual({ occupied_count: '0', claims: '0' });
  });

  it('responde solamente después de confirmar el lote en PostgreSQL', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const transaction = new PostgresTransactionQuery();
    let releaseCommit!: () => void;
    let signalCommit!: () => void;
    const commitGate = new Promise<void>((resolve) => { releaseCommit = resolve; });
    const commitReached = new Promise<void>((resolve) => { signalCommit = resolve; });
    const originalCommit = transaction.commit.bind(transaction);
    vi.spyOn(transaction, 'commit').mockImplementation(async (client) => {
      signalCommit();
      await commitGate;
      await originalCommit(client);
    });
    const waitingRepository = new PostgresClaimRepository(
      postgres, new PostgresClaimQuery(postgres), transaction,
    );
    const creating = waitingRepository.create(randomUUID(), promotionUuid, 'pending-commit');
    let isSettled = false;
    void creating.then(
      () => { isSettled = true; },
      () => { isSettled = true; },
    );
    try {
      await commitReached;
      await new Promise((resolve) => setTimeout(resolve, 25));
      expect(isSettled).toBe(false);
      const claims = await pool.query<{ count: string }>(
        'SELECT count(*) FROM claims WHERE promotion_uuid = $1', [promotionUuid],
      );
      expect(claims.rows[0].count).toBe('0');
    } finally {
      releaseCommit();
    }
    expect((await creating).kind).toBe('created');
    const claims = await pool.query<{ count: string }>(
      'SELECT count(*) FROM claims WHERE promotion_uuid = $1', [promotionUuid],
    );
    expect(claims.rows[0].count).toBe('1');
  });

  it('finaliza los reclamos pendientes antes de cerrar el repositorio', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const closingRepository = new PostgresClaimRepository(
      postgres, new PostgresClaimQuery(postgres), new PostgresTransactionQuery(),
    );
    const creating = closingRepository.create(randomUUID(), promotionUuid, 'closing');
    await closingRepository.onModuleDestroy();
    expect((await creating).kind).toBe('created');
    await expect(closingRepository.create(randomUUID(), promotionUuid, 'late'))
      .rejects.toThrow('No se pueden registrar reclamos durante el cierre');
    const claims = await pool.query<{ count: string }>(
      'SELECT count(*) FROM claims WHERE promotion_uuid = $1', [promotionUuid],
    );
    expect(claims.rows[0].count).toBe('1');
  });

  it('cierra el pool de NestJS después de confirmar el lote pendiente', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({
        quarantineSeconds: 600,
        postgresParameters: {
          host: '127.0.0.1',
          port: Number(port),
          user,
          password,
          max: 10,
          options: `-c search_path=${schema}`,
        },
      }))
      .overrideProvider(ClaimWorker)
      .useValue({})
      .compile();
    const app = module.createNestApplication();
    await app.init();
    const appRepository = app.get(PostgresClaimRepository);
    const creating = appRepository.create(randomUUID(), promotionUuid, 'shutdown');
    await app.close();
    expect((await creating).kind).toBe('created');
    const claims = await pool.query<{ count: string }>(
      'SELECT count(*) FROM claims WHERE promotion_uuid = $1', [promotionUuid],
    );
    expect(claims.rows[0].count).toBe('1');
  });

  it('revierte el incremento de cupos cuando un reclamo duplicado no se inserta', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 2, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    expect(
      (await repository.create(randomUUID(), promotionUuid, 'first')).kind,
    ).toBe('created');
    expect(
      (await repository.create(randomUUID(), promotionUuid, 'first')).kind,
    ).toBe('duplicate');
    const next = await repository.create(randomUUID(), promotionUuid, 'second');
    expect(next.kind).toBe('created');
    if (next.kind !== 'created') throw new Error('No se creó el reclamo.');
    expect(next.claim.status).toBe('PENDING');
    const promotion = await pool.query<{ occupied_count: string }>(
      'SELECT occupied_count FROM promotions WHERE uuid = $1',
      [promotionUuid],
    );
    expect(promotion.rows[0].occupied_count).toBe('2');
  });

  it('revierte la transacción si la inserción falla durante la asignación', async () => {
    const promotionUuid = randomUUID();
    const claimUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 2, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    await repository.create(claimUuid, promotionUuid, 'first');
    await expect(
      repository.create(claimUuid, promotionUuid, 'second'),
    ).rejects.toThrow();
    const next = await repository.create(randomUUID(), promotionUuid, 'second');
    expect(next.kind).toBe('created');
    if (next.kind !== 'created') throw new Error('No se creó el reclamo.');
    expect(next.claim.status).toBe('PENDING');
    const promotion = await pool.query<{ occupied_count: string }>(
      'SELECT occupied_count FROM promotions WHERE uuid = $1',
      [promotionUuid],
    );
    expect(promotion.rows[0].occupied_count).toBe('2');
  });

  it('rechaza el reclamo si la promoción vence mientras espera el bloqueo', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    const client = await pool.connect();
    let transactionOpen = false;
    try {
      await client.query('BEGIN');
      transactionOpen = true;
      await client.query('SELECT uuid FROM promotions WHERE uuid = $1 FOR UPDATE', [
        promotionUuid,
      ]);
      const creating = Promise.all([
        repository.create(randomUUID(), promotionUuid, 'late'),
        repository.create(randomUUID(), promotionUuid, 'late'),
        repository.create(randomUUID(), promotionUuid, 'another-late'),
      ]);
      let isWaiting = false;
      for (let attempt = 0; attempt < 40 && !isWaiting; attempt++) {
        const blocked = await pool.query<{ is_waiting: boolean }>(
          `SELECT EXISTS (
             SELECT 1 FROM pg_stat_activity
             WHERE $1 = ANY(pg_blocking_pids(pid))
           ) AS is_waiting`,
          [client.processID],
        );
        isWaiting = blocked.rows[0].is_waiting;
        if (!isWaiting) await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(isWaiting).toBe(true);
      await client.query(
        "UPDATE promotions SET ends_at = clock_timestamp() - interval '1 second' WHERE uuid = $1",
        [promotionUuid],
      );
      await client.query('COMMIT');
      transactionOpen = false;
      expect((await creating).map((result) => result.kind)).toEqual([
        'promotion-not-active', 'promotion-not-active', 'promotion-not-active',
      ]);
      const result = await pool.query<{ occupied_count: string; claims: string }>(
        `SELECT occupied_count,
           (SELECT count(*) FROM claims WHERE promotion_uuid = $1) AS claims
         FROM promotions WHERE uuid = $1`,
        [promotionUuid],
      );
      expect(result.rows[0]).toEqual({ occupied_count: '0', claims: '0' });
    } finally {
      if (transactionOpen) await client.query('ROLLBACK');
      client.release();
    }
  });

  it('rechaza reclamos fuera de vigencia aunque sean duplicados', async () => {
    const promotionUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() + interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    expect(
      (await repository.create(randomUUID(), promotionUuid, 'person')).kind,
    ).toBe('promotion-not-active');
    await pool.query(
      "UPDATE promotions SET starts_at = clock_timestamp() - interval '1 minute' WHERE uuid = $1",
      [promotionUuid],
    );
    const created = await repository.create(randomUUID(), promotionUuid, 'person');
    expect(created.kind).toBe('created');
    if (created.kind !== 'created') throw new Error('No se creó el reclamo.');
    expect(created.claim.status).toBe('PENDING');
    await pool.query(
      "UPDATE promotions SET ends_at = clock_timestamp() - interval '1 second' WHERE uuid = $1",
      [promotionUuid],
    );
    expect(
      (await repository.create(randomUUID(), promotionUuid, 'person')).kind,
    ).toBe('promotion-not-active');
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

  it('aplica una nueva cuarentena tras otro rechazo y libera el cupo sin espera', async () => {
    const promotionUuid = randomUUID();
    const firstUuid = randomUUID();
    const secondUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    await repository.create(firstUuid, promotionUuid, 'first-rejection');
    await repository.create(secondUuid, promotionUuid, 'second-rejection');

    for (const claimUuid of [firstUuid, secondUuid]) {
      const reserved = await work.reserve();
      expect(reserved?.claimUuid).toBe(claimUuid);
      if (!reserved) throw new Error('No se pudo reservar el reclamo.');
      await work.complete(reserved, 'REJECTED', 37);
      const quarantine = await pool.query<{ remaining_seconds: number }>(
        `SELECT EXTRACT(EPOCH FROM quarantine_until - clock_timestamp())::float8 AS remaining_seconds
         FROM claims WHERE uuid = $1`,
        [claimUuid],
      );
      expect(quarantine.rows[0].remaining_seconds).toBeGreaterThan(30);
      expect(quarantine.rows[0].remaining_seconds).toBeLessThanOrEqual(37);
      expect(await work.maintain()).toBe(false);
      await pool.query(
        "UPDATE claims SET quarantine_until = clock_timestamp() - interval '1 second' WHERE uuid = $1",
        [claimUuid],
      );
      expect(await work.maintain()).toBe(true);
    }

    expect((await repository.find(firstUuid))?.status).toBe('FAILED');
    expect((await repository.find(secondUuid))?.status).toBe('FAILED');
    const promotion = await pool.query<{ occupied_count: string }>(
      'SELECT occupied_count FROM promotions WHERE uuid = $1',
      [promotionUuid],
    );
    expect(promotion.rows[0].occupied_count).toBe('0');
    expect(
      (await repository.create(randomUUID(), promotionUuid, 'next-person')).kind,
    ).toBe('created');
    const next = await work.reserve();
    expect(next?.userUuid).toBe('next-person');
    if (!next) throw new Error('No se pudo reservar el siguiente reclamo.');
    await work.complete(next, 'CONFIRMED', 37);
  });

  it('mantiene FIFO y la capacidad ante reasignaciones y reclamos simultáneos', async () => {
    const promotionUuid = randomUUID();
    const claimUuids = Array.from({ length: 5 }, () => randomUUID());
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 2, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    for (let index = 0; index < 4; index++) {
      await repository.create(claimUuids[index], promotionUuid, `concurrent-${index}`);
    }
    for (const claimUuid of claimUuids.slice(0, 2)) {
      const reserved = await work.reserve();
      expect(reserved?.claimUuid).toBe(claimUuid);
      if (!reserved) throw new Error('No se pudo reservar el reclamo.');
      await work.complete(reserved, 'REJECTED', 600);
    }
    await pool.query(
      "UPDATE claims SET quarantine_until = clock_timestamp() - interval '1 second' WHERE uuid = ANY($1::uuid[])",
      [claimUuids.slice(0, 2)],
    );

    const results = await Promise.all([
      ...Array.from({ length: 8 }, () => work.maintain()),
      repository.create(claimUuids[4], promotionUuid, 'concurrent-new'),
    ]);
    expect(results[8]).toMatchObject({
      kind: 'created',
      claim: { status: 'WAITING' },
    });
    await work.maintain();
    const claims = await pool.query<{
      uuid: string;
      status: string;
      quarantine_until: Date | null;
    }>(
      'SELECT uuid, status, quarantine_until FROM claims WHERE promotion_uuid = $1 ORDER BY queue_number',
      [promotionUuid],
    );
    expect(claims.rows.map((claim) => claim.status)).toEqual([
      'FAILED',
      'FAILED',
      'PENDING',
      'PENDING',
      'WAITING',
    ]);
    expect(claims.rows.slice(0, 2).every((claim) => claim.quarantine_until === null)).toBe(true);
    const promotion = await pool.query<{ occupied_count: string }>(
      'SELECT occupied_count FROM promotions WHERE uuid = $1',
      [promotionUuid],
    );
    expect(promotion.rows[0].occupied_count).toBe('2');
    await pool.query(
      "UPDATE claims SET retry_at = clock_timestamp() + interval '1 hour' WHERE promotion_uuid = $1 AND status = 'PENDING'",
      [promotionUuid],
    );
  });

  it('revierte la liberación de cuarentena si falla la transacción y permite reintentar', async () => {
    const promotionUuid = randomUUID();
    const claimUuid = randomUUID();
    await pool.query(
      `INSERT INTO promotions (uuid, capacity, starts_at, ends_at, created_at)
       VALUES ($1, 1, clock_timestamp() - interval '1 minute',
         clock_timestamp() + interval '1 hour', clock_timestamp() - interval '1 hour')`,
      [promotionUuid],
    );
    await repository.create(claimUuid, promotionUuid, 'rollback');
    const reserved = await work.reserve();
    expect(reserved?.claimUuid).toBe(claimUuid);
    if (!reserved) throw new Error('No se pudo reservar el reclamo.');
    await work.complete(reserved, 'REJECTED', 600);
    await pool.query(
      "UPDATE claims SET quarantine_until = clock_timestamp() - interval '1 second' WHERE uuid = $1",
      [claimUuid],
    );

    const query = new PostgresClaimWorkQuery(postgres);
    const failingWork = new PostgresClaimWorkRepository(
      postgres,
      query,
      new PostgresTransactionQuery(),
    );
    vi.spyOn(query, 'decrementOccupiedCount').mockRejectedValueOnce(
      new Error('Error de prueba al liberar el cupo'),
    );
    await expect(failingWork.maintain()).rejects.toThrow(
      'Error de prueba al liberar el cupo',
    );
    const state = await pool.query<{
      occupied_count: string;
      quarantine_until: Date | null;
    }>(
      `SELECT p.occupied_count, c.quarantine_until
       FROM promotions p JOIN claims c ON c.promotion_uuid = p.uuid
       WHERE c.uuid = $1`,
      [claimUuid],
    );
    expect(state.rows[0].occupied_count).toBe('1');
    expect(state.rows[0].quarantine_until).toBeInstanceOf(Date);
    expect(await work.maintain()).toBe(true);
    const released = await pool.query<{
      occupied_count: string;
      quarantine_until: Date | null;
    }>(
      `SELECT p.occupied_count, c.quarantine_until
       FROM promotions p JOIN claims c ON c.promotion_uuid = p.uuid
       WHERE c.uuid = $1`,
      [claimUuid],
    );
    expect(released.rows[0]).toEqual({
      occupied_count: '0',
      quarantine_until: null,
    });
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

  it('reporta estados y cuarentenas desde PostgreSQL, incluso al reasignar y vencer', async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PostgresConfig)
      .useValue({ conn: () => pool })
      .overrideProvider(ClaimWorker)
      .useValue({})
      .compile();
    const app = module.createNestApplication();
    await app.init();
    try {
      const createPromotion = () =>
        request(app.getHttpServer())
          .post('/promotions')
          .send({
            capacity: 2,
            starts_at: new Date(Date.now() - 60_000).toISOString(),
            ends_at: new Date(Date.now() + 60_000).toISOString(),
          })
          .expect(201);
      const promotion = await createPromotion();
      const promotionUuid: string = promotion.body.promotionUuid;
      const report = () =>
        request(app.getHttpServer())
          .get(`/promotions/${promotionUuid}/report`)
          .expect(200);
      expect((await report()).body).toEqual({
        promotionUuid,
        confirmed: 0,
        pending: 0,
        waiting: 0,
        failed: 0,
        quarantined: 0,
      });

      const claimUuids: string[] = [];
      for (let index = 0; index < 4; index++) {
        const created = await request(app.getHttpServer())
          .post(`/promotions/${promotionUuid}/claims`)
          .send({ user_uuid: `report-person-${index}` })
          .expect(201);
        claimUuids.push(created.body.claimUuid);
      }
      const confirmed = await work.reserve();
      expect(confirmed?.claimUuid).toBe(claimUuids[0]);
      if (!confirmed) throw new Error('No se pudo reservar el reclamo.');
      await work.complete(confirmed, 'CONFIRMED', 600);
      const rejected = await work.reserve();
      expect(rejected?.claimUuid).toBe(claimUuids[1]);
      if (!rejected) throw new Error('No se pudo reservar el reclamo.');
      await work.complete(rejected, 'REJECTED', 600);

      const otherPromotion = await createPromotion();
      await request(app.getHttpServer())
        .post(`/promotions/${otherPromotion.body.promotionUuid}/claims`)
        .send({ user_uuid: 'other-promotion' })
        .expect(201);
      expect((await report()).body).toEqual({
        promotionUuid,
        confirmed: 1,
        pending: 0,
        waiting: 2,
        failed: 1,
        quarantined: 1,
      });

      await pool.query(
        "UPDATE claims SET quarantine_until = clock_timestamp() - interval '1 second' WHERE uuid = $1",
        [claimUuids[1]],
      );
      expect((await report()).body.quarantined).toBe(1);
      expect(await work.maintain()).toBe(true);
      expect((await report()).body).toEqual({
        promotionUuid,
        confirmed: 1,
        pending: 1,
        waiting: 1,
        failed: 1,
        quarantined: 0,
      });

      await pool.query(
        `UPDATE promotions SET created_at = clock_timestamp() - interval '1 minute',
         ends_at = clock_timestamp() - interval '1 second' WHERE uuid = $1`,
        [promotionUuid],
      );
      expect((await report()).body).toEqual({
        promotionUuid,
        confirmed: 1,
        pending: 1,
        waiting: 0,
        failed: 2,
        quarantined: 0,
      });
      await request(app.getHttpServer())
        .get(`/claims/${claimUuids[3]}`)
        .expect(200)
        .expect(({ body }) => expect(body.status).toBe('FAILED'));
      await request(app.getHttpServer())
        .get(`/promotions/${randomUUID()}/report`)
        .expect(404);
    } finally {
      await app.close();
    }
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

  it('reasigna automáticamente después de un rechazo y confirma al primero en espera', async () => {
    let resolveRejection: () => void = () => {
      throw new Error('La confirmación todavía no está preparada.');
    };
    const rejection = new Promise<'REJECTED'>((resolve) => {
      resolveRejection = () => resolve('REJECTED');
    });
    const confirm = vi.fn(
      async ({ userUuid }: { userUuid: string }): Promise<'CONFIRMED' | 'REJECTED'> =>
        userUuid === 'worker-first' ? rejection : 'CONFIRMED',
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PostgresConfig)
      .useValue({ conn: () => pool })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ quarantineSeconds: 1 }))
      .overrideProvider(HttpConfirmationProvider)
      .useValue({ confirm })
      .compile();
    const app = module.createNestApplication();
    await app.init();
    try {
      const promotion = await request(app.getHttpServer())
        .post('/promotions')
        .send({
          capacity: 1,
          starts_at: new Date(Date.now() - 60_000).toISOString(),
          ends_at: new Date(Date.now() + 60_000).toISOString(),
        })
        .expect(201);
      const first = await request(app.getHttpServer())
        .post(`/promotions/${promotion.body.promotionUuid}/claims`)
        .send({ user_uuid: 'worker-first' })
        .expect(201);
      const second = await request(app.getHttpServer())
        .post(`/promotions/${promotion.body.promotionUuid}/claims`)
        .send({ user_uuid: 'worker-second' })
        .expect(201);
      expect(first.body.status).toBe('PENDING');
      expect(second.body.status).toBe('WAITING');
      resolveRejection();

      let status = 'WAITING';
      for (let attempt = 0; attempt < 100 && status !== 'CONFIRMED'; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const found = await request(app.getHttpServer())
          .get(`/claims/${second.body.claimUuid}`)
          .expect(200);
        status = found.body.status;
      }
      expect(status).toBe('CONFIRMED');
      const failed = await request(app.getHttpServer())
        .get(`/claims/${first.body.claimUuid}`)
        .expect(200);
      expect(failed.body.status).toBe('FAILED');
      expect(confirm).toHaveBeenCalledTimes(2);
    } finally {
      resolveRejection();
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
