import { describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import type { QueryResult } from 'pg';
import { POSTGRES_DATABASE_NAMES } from '../../../../../src/infrastructure/persistence/postgres/constants/postgres.constants.ts';
import { PostgresConfig } from '../../../../../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';
import type { PostgresPromotionReportRow } from '../../../../../src/infrastructure/persistence/postgres/entity/postgres-promotion.entity.ts';
import { PostgresPromotionQuery } from '../../../../../src/infrastructure/persistence/postgres/query/postgres-promotion.query.ts';
import { PostgresPromotionRepository } from '../../../../../src/infrastructure/repository/postgres-promotion.repository.ts';
import { Promotion } from '../../../../../src/domain/promotion/entity/promotion.entity.ts';

describe('Consulta PostgreSQL de promociones', () => {
  it('mapea la promoción de dominio a los parámetros de persistencia', async () => {
    const insert = vi.fn().mockResolvedValue(undefined);
    const repository = new PostgresPromotionRepository({
      insert,
    } as unknown as PostgresPromotionQuery);
    const promotion = Promotion.create({
      uuid: 'promotion-uuid',
      capacity: 25,
      startsAt: new Date('2026-12-15T00:00:00.000Z'),
      endsAt: new Date('2026-12-16T00:00:00.000Z'),
      createdAt: new Date('2026-12-14T00:00:00.000Z'),
    });

    await repository.save(promotion);

    expect(insert).toHaveBeenCalledWith({
      uuid: promotion.uuid,
      capacity: promotion.capacity,
      starts_at: promotion.startsAt,
      ends_at: promotion.endsAt,
      created_at: promotion.createdAt,
    });
  });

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
    const result: QueryResult = {
      command: 'INSERT',
      rowCount: 1,
      oid: 0,
      rows: [],
      fields: [],
    };
    const poolQuery = vi.spyOn(pool, 'query').mockImplementation(
      (): Promise<QueryResult> => Promise.resolve(result),
    );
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
      await postgresConfig.onApplicationShutdown();
    }
  });

  it('rechaza conteos fuera del rango seguro sin devolver métricas imprecisas', async () => {
    const postgresConfig = new PostgresConfig(
      new ConfigService({
        postgresParameters: { host: 'localhost', port: 5432, user: 'user' },
      }),
    );
    const pool = postgresConfig.conn(POSTGRES_DATABASE_NAMES.LIMITED_SLOTS);
    const result: QueryResult<PostgresPromotionReportRow> = {
      command: 'SELECT',
      rowCount: 1,
      oid: 0,
      rows: [{
        promotion_uuid: 'promotion-uuid',
        confirmed: '9007199254740992',
        pending: '0',
        waiting: '0',
        failed: '0',
        quarantined: '0',
      }],
      fields: [],
    };
    const poolQuery = vi.spyOn(pool, 'query').mockImplementation(
      (): Promise<QueryResult<PostgresPromotionReportRow>> =>
        Promise.resolve(result),
    );
    const repository = new PostgresPromotionRepository(
      new PostgresPromotionQuery(postgresConfig),
    );

    try {
      await expect(repository.findReport('promotion-uuid')).rejects.toThrow(
        'El conteo del reporte de promoción no es un entero seguro.',
      );
      expect(poolQuery).toHaveBeenCalledWith(
        expect.stringContaining('WHERE p.uuid = $1'),
        ['promotion-uuid'],
      );
    } finally {
      await postgresConfig.onApplicationShutdown();
    }
  });
});
