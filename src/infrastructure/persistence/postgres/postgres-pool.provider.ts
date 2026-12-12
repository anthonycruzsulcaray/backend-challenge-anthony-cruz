import { Pool } from 'pg';

export function createPostgresPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL must be configured.');
  }

  const maxConnections = Number(process.env.POSTGRES_POOL_MAX ?? 10);
  if (!Number.isSafeInteger(maxConnections) || maxConnections < 1) {
    throw new Error('POSTGRES_POOL_MAX must be a positive integer.');
  }

  return new Pool({
    connectionString,
    max: maxConnections,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  });
}
