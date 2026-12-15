import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { CreateClaimUseCase } from '../../../application/use-cases/claim/create-claim.use-case.ts';
import { CreatePromotionUseCase } from '../../../application/use-cases/promotion/create-promotion.use-case.ts';
import { GetPromotionReportUseCase } from '../../../application/use-cases/promotion/get-promotion-report.use-case.ts';
import { InvalidPromotionError } from '../../../domain/promotion/errors/invalid-promotion.error.ts';
import type { CreateClaimBody } from '../dtos/create-claim.body.ts';
import type { CreatePromotionBody } from '../dtos/create-promotion.body.ts';
import type {
  ClaimResponse,
  CreatePromotionResponse,
  PromotionReportResponse,
} from '../dtos/responses.ts';
import { createClaimSchema } from '../validation/create-claim.schema.ts';
import { createPromotionSchema } from '../validation/create-promotion.schema.ts';
import { uuidSchema } from '../validation/uuid.schema.ts';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.ts';

@Controller('promotions')
export class PromotionsController {
  constructor(
    private readonly createPromotionUseCase: CreatePromotionUseCase,
    private readonly createClaimUseCase: CreateClaimUseCase,
    private readonly getPromotionReportUseCase: GetPromotionReportUseCase,
  ) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createPromotion(
    @Body(new ZodValidationPipe(createPromotionSchema)) body: CreatePromotionBody
  ): Promise<CreatePromotionResponse> {
    try {
      const input = {
        capacity: body.capacity,
        startsAt: new Date(body.starts_at),
        endsAt: new Date(body.ends_at),
      };
      const promotion = await this.createPromotionUseCase.execute(input);
      return {
        promotion_uuid: promotion.uuid,
        capacity: promotion.capacity,
        starts_at: promotion.startsAt.toISOString(),
        ends_at: promotion.endsAt.toISOString(),
        created_at: promotion.createdAt.toISOString(),
        status: promotion.getStatus(new Date()),
      };
    } catch (error) {
      if (error instanceof InvalidPromotionError) {
        throw new BadRequestException(error.message);
      }

      throw error;
    }
  }

  @Get(':promotion_uuid/report')
  async getReport(
    @Param('promotion_uuid', new ZodValidationPipe(uuidSchema))
    promotionUuid: string,
  ): Promise<PromotionReportResponse> {
    const report = await this.getPromotionReportUseCase.execute(promotionUuid);
    if (!report) {
      throw new NotFoundException('La promoción no existe.');
    }
    return {
      promotion_uuid: report.promotionUuid,
      confirmed: report.confirmed,
      pending: report.pending,
      waiting: report.waiting,
      failed: report.failed,
      quarantined: report.quarantined,
    };
  }

  @Post(':promotion_uuid/claims')
  async createClaim(
    @Param('promotion_uuid', new ZodValidationPipe(uuidSchema))
    promotionUuid: string,
    @Body(new ZodValidationPipe(createClaimSchema)) body: CreateClaimBody,
  ): Promise<ClaimResponse> {
    const result = await this.createClaimUseCase.execute(
      promotionUuid,
      body.user_uuid,
    );
    switch (result.kind) {
      case 'promotion-not-found':
        throw new NotFoundException('La promoción no existe.');
      case 'promotion-not-active':
        throw new ConflictException('La promoción no está vigente.');
      case 'duplicate':
        throw new ConflictException('El usuario ya reclamó esta promoción.');
      case 'created':
        return {
          claim_uuid: result.claim.uuid,
          promotion_uuid: result.claim.promotionUuid,
          status: result.claim.status,
          created_at: result.claim.createdAt.toISOString(),
        };
    }
  }
}
