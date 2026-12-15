import { randomUUID } from 'node:crypto';
import type { CreateClaimResult } from '../../../domain/claim/entity/create-claim-result.entity.ts';
import type { ClaimRepository } from '../../../domain/claim/repository/claim.repository.ts';

export class CreateClaimUseCase {
  constructor(private readonly claimRepository: ClaimRepository) {}

  execute(promotionUuid: string, userUuid: string): Promise<CreateClaimResult> {
    const claimUuid = randomUUID();

    return this.claimRepository.create(claimUuid, promotionUuid, userUuid);
  }
}
