import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from '../app.properties.ts';
import { PromotionsModule } from './modules/promotions.module.ts';

@Module({
  imports: [
    ConfigModule.forRoot({
      load: [configuration],
      isGlobal: true,
    }),
    PromotionsModule,
  ],
})
export class AppModule {}
