import type { PromotionReportRepository } from '../../../domain/promotion/repository/promotion-report.repository.ts';

export class GetPromotionReportUseCase {
  constructor(private readonly promotionReportRepository: PromotionReportRepository) {}

  execute(promotionUuid: string) {
    return this.promotionReportRepository.findReport(promotionUuid);
  }
}
