import type { ClaimWork } from '../entity/claim-work.entity.ts';

export const CLAIM_WORK_REPOSITORY = Symbol('CLAIM_WORK_REPOSITORY');

export interface ClaimWorkRepository {
  reserve(): Promise<ClaimWork | null>;
  complete(
    work: ClaimWork,
    status: 'CONFIRMED' | 'REJECTED',
    quarantineSeconds: number,
  ): Promise<void>;
  retry(work: ClaimWork): Promise<void>;
  maintain(): Promise<boolean>;
}
