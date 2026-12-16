import { Module } from '@nestjs/common';
import { CreatePromotionUseCase } from '../../application/use-cases/promotion/create-promotion.use-case.ts';
import { GetPromotionReportUseCase } from '../../application/use-cases/promotion/get-promotion-report.use-case.ts';
import {
  PROMOTION_REPOSITORY,
  type PromotionRepository,
} from '../../domain/promotion/repository/promotion.repository.ts';
import {
  PROMOTION_REPORT_REPOSITORY,
  type PromotionReportRepository,
} from '../../domain/promotion/repository/promotion-report.repository.ts';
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
    {
      provide: GetPromotionReportUseCase,
      inject: [PROMOTION_REPORT_REPOSITORY],
      useFactory: (promotionReportRepository: PromotionReportRepository) =>
        new GetPromotionReportUseCase(promotionReportRepository),
    },
  ],
})
export class PromotionsModule {}