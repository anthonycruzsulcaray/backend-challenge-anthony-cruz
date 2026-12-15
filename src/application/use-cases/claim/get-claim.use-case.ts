import type { ClaimRepository } from '../../../domain/claim/repository/claim.repository.ts';

export class GetClaimUseCase {
  constructor(private readonly claimRepository: ClaimRepository) {}

  execute(uuid: string) {
    return this.claimRepository.find(uuid);
  }
}
