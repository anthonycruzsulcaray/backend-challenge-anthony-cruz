import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { POSTGRES_POOL } from './postgres.constants.js';
import type { Pool } from 'pg';

@Injectable()
export class PostgresPoolLifecycle implements OnApplicationShutdown {
  private readonly logger = new Logger(PostgresPoolLifecycle.name);

  constructor(@Inject(POSTGRES_POOL) private readonly pool: Pool) {
    this.pool.on('error', (error: Error) => {
      this.logger.error(
        'Unexpected error on an idle PostgreSQL connection.',
        error.stack,
      );
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
