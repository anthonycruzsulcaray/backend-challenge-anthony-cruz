import { describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PostgresConfig } from '../../../../../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';

describe('Conexión de PostgreSQL', () => {
  it('exige el nombre de la base cuando no se especifica uno en la conexión', () => {
    const postgresConfig = new PostgresConfig(
      new ConfigService({
        postgresParameters: { host: 'localhost', port: 5432, user: 'user' },
      }),
    );

    expect(() => postgresConfig.conn()).toThrow(
      'Debe configurarse el nombre de la base de datos de PostgreSQL.',
    );
  });

  it('reutiliza un pool por base de datos y los cierra al apagar NestJS', async () => {
    const postgresConfig = new PostgresConfig(
      new ConfigService({
        postgresParameters: {
          host: 'localhost',
          port: 5432,
          user: 'user',
          password: 'password',
          max: 2,
        },
      }),
    );
    const mainPool = postgresConfig.conn('main');
    const secondMainPool = postgresConfig.conn('main');
    const otherPool = postgresConfig.conn('other');
    const mainPoolEnd = vi.spyOn(mainPool, 'end');
    const otherPoolEnd = vi.spyOn(otherPool, 'end');

    expect(secondMainPool).toBe(mainPool);
    expect(otherPool).not.toBe(mainPool);

    await postgresConfig.onApplicationShutdown();

    expect(mainPoolEnd).toHaveBeenCalledOnce();
    expect(otherPoolEnd).toHaveBeenCalledOnce();
  });

  it('registra errores de conexiones inactivas sin propagar el evento sin manejar', async () => {
    const postgresConfig = new PostgresConfig(
      new ConfigService({
        postgresParameters: { host: 'localhost', port: 5432, user: 'user' },
      }),
    );
    const pool = postgresConfig.conn('main');
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const error = new Error('Conexión interrumpida');

    try {
      expect(() => pool.emit('error', error)).not.toThrow();
      expect(logError).toHaveBeenCalledWith(
        'Error en una conexión inactiva de PostgreSQL.',
        error.stack,
      );
    } finally {
      logError.mockRestore();
      await postgresConfig.onApplicationShutdown();
    }
  });
});
