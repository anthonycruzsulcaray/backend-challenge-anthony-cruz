import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from '../app.properties.ts';
import { PromotionsModule } from './modules/promotions.module.ts';
import { ClaimsModule } from './modules/claims.module.ts';
import { OpenApiController } from './http/controllers/openapi.controller.ts';

@Module({
  imports: [
    ConfigModule.forRoot({
      load: [configuration],
      isGlobal: true,
    }),
    PromotionsModule,
    ClaimsModule,
  ],
  controllers: [OpenApiController],
})
export class AppModule {}
