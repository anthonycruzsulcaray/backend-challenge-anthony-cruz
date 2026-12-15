import type { ConfirmationStatus } from '../../../domain/claim/entity/confirmation-status.entity.ts';
import type { ClaimWorkRepository } from '../../../domain/claim/repository/claim-work.repository.ts';
import type { ConfirmationProvider } from '../../../domain/claim/repository/confirmation-provider.ts';

export class ProcessClaimWorkUseCase {
  constructor(
    private readonly workRepository: ClaimWorkRepository,
    private readonly confirmationProvider: ConfirmationProvider,
    private readonly quarantineSeconds: number,
  ) {}

  async execute(): Promise<boolean> {
    const maintained = await this.workRepository.maintain();
    const work = await this.workRepository.reserve();
    if (!work) {
      return maintained;
    }

    let status: ConfirmationStatus;
    try {
      const request = {
        claimUuid: work.claimUuid,
        promotionUuid: work.promotionUuid,
        userUuid: work.userUuid,
      };
      status = await this.confirmationProvider.confirm(request);
    } catch (error) {
      await this.workRepository.retry(work);
      throw error;
    }
    await this.workRepository.complete(work, status, this.quarantineSeconds);
    return true;
  }
}
