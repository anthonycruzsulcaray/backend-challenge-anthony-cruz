import { randomUUID } from 'node:crypto';
import type {
  ClaimRepository,
  CreateClaimResult,
} from '../../domain/claim/repositories/claim.repository.ts';

export class CreateClaimUseCase {
  constructor(private readonly claimRepository: ClaimRepository) {}

  execute(promotionUuid: string, userUuid: string): Promise<CreateClaimResult> {
    return this.claimRepository.create(randomUUID(), promotionUuid, userUuid);
  }
}
