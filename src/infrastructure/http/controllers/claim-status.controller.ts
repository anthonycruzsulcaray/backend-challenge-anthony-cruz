import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { GetClaimUseCase } from '../../../application/use-cases/claim/get-claim.use-case.ts';
import type { ClaimResponse } from '../dtos/responses.ts';
import { uuidSchema } from '../validation/uuid.schema.ts';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.ts';

@Controller('claims')
export class ClaimStatusController {
  constructor(private readonly getClaim: GetClaimUseCase) {}

  @Get(':claim_uuid')
  async find(
    @Param('claim_uuid', new ZodValidationPipe(uuidSchema))
    claimUuid: string,
  ): Promise<ClaimResponse> {
    const claim = await this.getClaim.execute(claimUuid);
    if (!claim) {
      throw new NotFoundException('El reclamo no existe.');
    }
    return {
      claim_uuid: claim.uuid,
      promotion_uuid: claim.promotionUuid,
      status: claim.status,
      created_at: claim.createdAt.toISOString(),
    };
  }
}
