import type { ClaimWork } from '../entity/claim-work.entity.ts';
import type { ConfirmationStatus } from '../entity/confirmation-status.entity.ts';

export const CLAIM_WORK_REPOSITORY = Symbol('CLAIM_WORK_REPOSITORY');

export interface ClaimWorkRepository {
  reserve(): Promise<ClaimWork | null>;
  complete(work: ClaimWork, status: ConfirmationStatus, quarantineSeconds: number): Promise<void>;
  retry(work: ClaimWork): Promise<void>;
  maintain(): Promise<boolean>;
}
