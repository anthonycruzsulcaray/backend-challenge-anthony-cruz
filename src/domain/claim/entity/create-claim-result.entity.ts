import type { Claim } from './claim.entity.ts';

export type CreateClaimResult =
  | { kind: 'created'; claim: Claim }
  | { kind: 'promotion-not-found' }
  | { kind: 'promotion-not-active' }
  | { kind: 'duplicate' };
