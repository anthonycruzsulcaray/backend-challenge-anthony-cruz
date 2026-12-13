import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import type { QueryResult } from 'pg';
import { POSTGRES_DATABASE_NAMES } from '../../../../../src/infrastructure/persistence/postgres/constants/postgres.constants.ts';
import { PostgresConfig } from '../../../../../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';
import { PostgresPromotionQuery } from '../../../../../src/infrastructure/persistence/postgres/query/postgres-promotion.query.ts';

describe('Consulta PostgreSQL de promociones', () => {
  it('selecciona la base por constante y parametriza los datos de la promoción', async () => {
    const postgresConfig = new PostgresConfig(
      new ConfigService({
        postgresParameters: {
          host: 'localhost',
          port: 5432,
          user: 'user',
        },
      }),
    );
    const pool = postgresConfig.conn(POSTGRES_DATABASE_NAMES.LIMITED_SLOTS);
    const connection = vi.spyOn(postgresConfig, 'conn');
    const poolQuery = vi.spyOn(pool, 'query').mockResolvedValue({
      command: 'INSERT',
      rowCount: 1,
      oid: 0,
      rows: [],
      fields: [],
    } satisfies QueryResult);
    const promotionQuery = new PostgresPromotionQuery(postgresConfig);
    const startsAt = new Date('2026-12-15T00:00:00.000Z');
    const endsAt = new Date('2026-12-16T00:00:00.000Z');
    const createdAt = new Date('2026-12-14T00:00:00.000Z');

    try {
      await promotionQuery.insert({
        uuid: 'promotion-uuid',
        capacity: 25,
        starts_at: startsAt,
        ends_at: endsAt,
        created_at: createdAt,
      });

      expect(connection).toHaveBeenCalledWith(
        POSTGRES_DATABASE_NAMES.LIMITED_SLOTS,
      );
      expect(poolQuery).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO promotions'),
        ['promotion-uuid', 25, startsAt, endsAt, createdAt],
      );
    } finally {
      await postgresConfig.onModuleDestroy();
    }
  });
});
