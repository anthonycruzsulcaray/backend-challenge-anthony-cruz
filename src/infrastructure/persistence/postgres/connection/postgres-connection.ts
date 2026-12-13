import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool, type PoolConfig } from 'pg';

@Injectable()
export class PostgresConfig implements OnApplicationShutdown {
  private readonly logger = new Logger(PostgresConfig.name);
  private readonly connections = new Map<string, Pool>();
  private readonly configParameters: PoolConfig;

  constructor(configService: ConfigService) {
    this.configParameters =
      configService.getOrThrow<PoolConfig>('postgresParameters');
  }

  conn(database?: string): Pool {
    const databaseName = database ?? this.configParameters.database;
    if (!databaseName) {
      throw new Error(
        'Debe configurarse el nombre de la base de datos de PostgreSQL.',
      );
    }

    const existingConnection = this.connections.get(databaseName);
    if (existingConnection) {
      return existingConnection;
    }

    const connection = new Pool({
      ...this.configParameters,
      database: databaseName,
    });
    connection.on('error', (error: Error) => {
      this.logger.error(
        'Error en una conexión inactiva de PostgreSQL.',
        error.stack,
      );
    });
    this.connections.set(databaseName, connection);
    return connection;
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(
      Array.from(this.connections.values(), (connection) => connection.end()),
    );
  }
}
