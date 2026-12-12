import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { CreatePromotionUseCase } from '../../../application/use-cases/create-promotion.use-case.js';
import { InvalidPromotionError } from '../../../domain/promotions/invalid-promotion.error.js';
import { parseCreatePromotionRequest } from '../dtos/create-promotion.request.js';

@Controller()
export class AppController {
  constructor(private readonly createPromotionUseCase: CreatePromotionUseCase) {}

  @Post('promotions')
  @HttpCode(HttpStatus.CREATED)
  async createPromotion(@Body() body: unknown) {
    const input = parseCreatePromotionRequest(body);

    try {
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
