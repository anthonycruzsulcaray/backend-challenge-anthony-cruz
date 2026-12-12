import { Module } from '@nestjs/common';
import { PROMOTION_REPOSITORY } from '../../domain/promotion/repository/promotion.repository.ts';
import { PostgresConfig } from '../persistence/postgres/connection/postgres-connection.ts';
import { PostgresPromotionRepository } from '../repository/postgres-promotion.repository.ts';
import { PostgresPromotionQuery } from '../persistence/postgres/query/postgres-promotion.query.ts';

@Module({
  providers: [
    PostgresConfig,
    PostgresPromotionQuery,
    PostgresPromotionRepository,
    {
      provide: PROMOTION_REPOSITORY,
      useExisting: PostgresPromotionRepository,
    },
  ],
  exports: [PROMOTION_REPOSITORY, PostgresConfig],
})
export class PostgresModule {}
