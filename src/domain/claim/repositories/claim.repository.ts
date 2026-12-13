import type { Claim } from '../entity/claim.entity.ts';

export const CLAIM_REPOSITORY = Symbol('CLAIM_REPOSITORY');

export type CreateClaimResult =
  | { kind: 'created'; claim: Claim }
  | { kind: 'promotion-not-found' }
  | { kind: 'promotion-not-active' }
  | { kind: 'duplicate' };

export interface ClaimRepository {
  create(
    uuid: string,
    promotionUuid: string,
    userUuid: string,
  ): Promise<CreateClaimResult>;
  find(uuid: string): Promise<Claim | null>;
}
