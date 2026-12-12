import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { CreatePromotionUseCase } from '../../../application/use-cases/create-promotion.use-case.ts';
import { InvalidPromotionError } from '../../../domain/promotion/errors/invalid-promotion.error.ts';
import type { CreatePromotionBody } from '../dtos/create-promotion.body.ts';

@Controller('promotions')
export class PromotionsController {
  constructor(private readonly createPromotionUseCase: CreatePromotionUseCase) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createPromotion(@Body() body: CreatePromotionBody) {
    try {
      const input = {
        ...body,
        startsAt: new Date(body.startsAt),
        endsAt: new Date(body.endsAt),
      };
      const promotion = await this.createPromotionUseCase.execute(input);
      return {
        promotionId: promotion.id,
        capacity: promotion.capacity,
        startsAt: promotion.startsAt.toISOString(),
        endsAt: promotion.endsAt.toISOString(),
        createdAt: promotion.createdAt.toISOString(),
        status: promotion.getStatus(new Date()),
      };
    } catch (error) {
      if (error instanceof InvalidPromotionError) {
        throw new BadRequestException(error.message);
      }

      throw error;
    }
  }
}
