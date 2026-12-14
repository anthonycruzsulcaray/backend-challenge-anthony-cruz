import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';

@Injectable()
export class PostgresTransactionQuery {
  begin(client: PoolClient): Promise<void> {
    return client.query('BEGIN').then(() => undefined);
  }

  commit(client: PoolClient): Promise<void> {
    return client.query('COMMIT').then(() => undefined);
  }

  rollback(client: PoolClient): Promise<void> {
    return client.query('ROLLBACK').then(() => undefined);
  }
}
