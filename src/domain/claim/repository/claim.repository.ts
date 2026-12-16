import type { Claim } from '../entity/claim.entity.ts';
import type { CreateClaimResult } from '../entity/create-claim-result.entity.ts';

export const CLAIM_REPOSITORY = Symbol('CLAIM_REPOSITORY');

export type { CreateClaimResult } from '../entity/create-claim-result.entity.ts';

export interface ClaimRepository {
  create(
    uuid: string,
    promotionUuid: string,
    userUuid: string,
  ): Promise<CreateClaimResult>;
  find(uuid: string): Promise<Claim | null>;
}
