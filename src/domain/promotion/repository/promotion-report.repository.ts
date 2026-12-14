import type { PromotionReport } from '../entity/promotion-report.entity.ts';

export const PROMOTION_REPORT_REPOSITORY = Symbol('PROMOTION_REPORT_REPOSITORY');

export interface PromotionReportRepository {
  findReport(promotionUuid: string): Promise<PromotionReport | null>;
}
