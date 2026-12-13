import { Module } from '@nestjs/common';
import { CreatePromotionUseCase } from '../../application/use-cases/create-promotion.use-case.ts';
import {
  PROMOTION_REPOSITORY,
  type PromotionRepository,
} from '../../domain/promotion/repository/promotion.repository.ts';
import { PostgresModule } from './postgres.module.ts';
import { PromotionsController } from '../http/controllers/promotions.controller.ts';
import { ClaimsModule } from './claims.module.ts';

@Module({
  imports: [PostgresModule, ClaimsModule],
  controllers: [PromotionsController],
  providers: [
    {
      provide: CreatePromotionUseCase,
      inject: [PROMOTION_REPOSITORY],
      useFactory: (promotionRepository: PromotionRepository) =>
        new CreatePromotionUseCase(promotionRepository),
    },
  ],
})
export class PromotionsModule {}