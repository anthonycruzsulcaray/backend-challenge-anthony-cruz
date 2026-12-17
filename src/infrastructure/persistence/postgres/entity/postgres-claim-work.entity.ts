export interface PostgresReservedClaimRow {
  uuid: string;
  promotion_uuid: string;
  user_uuid: string;
}

export interface PostgresPromotionMaintenanceRow {
  uuid: string;
}

export interface PostgresQuarantinedClaimRow {
  uuid: string;
}
