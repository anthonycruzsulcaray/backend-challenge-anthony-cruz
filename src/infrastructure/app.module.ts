import { Module } from '@nestjs/common';
import {
  CreatePromotionUseCase,
  PROMOTION_REPOSITORY,
} from '../application/use-cases/create-promotion.use-case.js';
import type { PromotionRepository } from '../domain/promotions/promotion.repository.js';
import { AppController } from './http/controllers/app.controller.js';
import { POSTGRES_POOL } from './persistence/postgres/postgres.constants.js';
import { PostgresPoolLifecycle } from './persistence/postgres/postgres-pool-lifecycle.js';
import { createPostgresPool } from './persistence/postgres/postgres-pool.provider.js';
import { PostgresPromotionRepository } from './persistence/postgres/postgres-promotion.repository.js';

@Module({
  controllers: [AppController],
  providers: [
    PostgresPromotionRepository,
    PostgresPoolLifecycle,
    {
      provide: POSTGRES_POOL,
      useFactory: createPostgresPool,
    },
    {
      provide: PROMOTION_REPOSITORY,
      useExisting: PostgresPromotionRepository,
    },
    {
      provide: CreatePromotionUseCase,
      inject: [PROMOTION_REPOSITORY],
      useFactory: (promotionRepository: PromotionRepository) =>
        new CreatePromotionUseCase(promotionRepository),
    },
  ],
})
export class AppModule {}
