export interface PromotionReport {
  promotionUuid: string;
  confirmed: number;
  pending: number;
  waiting: number;
  failed: number;
  quarantined: number;
}
