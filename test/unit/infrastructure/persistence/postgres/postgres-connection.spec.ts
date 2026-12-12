import { describe, expect, it } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { PostgresConfig } from '../../../../../src/infrastructure/persistence/postgres/connection/postgres-connection.ts';

describe('Conexión de PostgreSQL', () => {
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

    await postgresConfig.onModuleDestroy();

    expect(mainPoolEnd).toHaveBeenCalledOnce();
    expect(otherPoolEnd).toHaveBeenCalledOnce();
  });
});
