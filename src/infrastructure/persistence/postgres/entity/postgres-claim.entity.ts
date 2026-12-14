import type { Claim } from '../../../../domain/claim/entity/claim.entity.ts';

export interface PostgresClaimRow {
  uuid: string;
  promotion_uuid: string;
  user_uuid: string;
  status: Claim['status'];
  created_at: Date;
}

export interface PostgresClaimInsert {
  uuid: string;
  userUuid: string;
  status: 'PENDING' | 'WAITING';
}

export interface PostgresReservedClaimRow {
  uuid: string;
  promotion_uuid: string;
  user_uuid: string;
}

export interface PostgresQuarantinedClaimRow {
  uuid: string;
}

export interface PostgresExistingClaimUserRow {
  user_uuid: string;
}
