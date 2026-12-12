import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { PROMOTION_REPOSITORY } from '../src/domain/promotion/repository/promotion.repository.ts';
import type { Promotion } from '../src/domain/promotion/entity/promotion.entity.ts';
import { AppModule } from './../src/infrastructure/app.module.ts';

describe('Controlador de promociones (e2e)', () => {
  let app: INestApplication<App>;
  const savedPromotions: Promotion[] = [];

  beforeEach(async () => {
    savedPromotions.length = 0;
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PROMOTION_REPOSITORY)
      .useValue({
        save: async (promotion: Promotion) => {
          savedPromotions.push(promotion);
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('no expone la ruta raíz predeterminada', () => {
    return request(app.getHttpServer()).get('/').expect(404);
  });

  it('crea una promoción con capacidad y período de vigencia válidos', async () => {
    const startsAt = new Date(Date.now() + 60_000).toISOString();
    const endsAt = new Date(Date.now() + 3_600_000).toISOString();

    const response = await request(app.getHttpServer())
      .post('/promotions')
      .send({ capacity: 50, startsAt, endsAt })
      .expect(201);

    expect(response.body).toMatchObject({
      capacity: 50,
      startsAt,
      endsAt,
      status: 'SCHEDULED',
    });
    expect(response.body.promotionId).toEqual(expect.any(String));
    expect(savedPromotions).toHaveLength(1);
  });

  it('acepta fechas interpretables sin exigir el formato ISO con zona horaria', async () => {
    const startsAt = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const endsAt = new Date(Date.now() + 172_800_000).toISOString().slice(0, 10);

    const response = await request(app.getHttpServer())
      .post('/promotions')
      .send({ capacity: 50, startsAt, endsAt })
      .expect(201);

    expect(response.body.startsAt).toBe(new Date(startsAt).toISOString());
    expect(response.body.endsAt).toBe(new Date(endsAt).toISOString());
  });

  it('rechaza una promoción que incumple las reglas del dominio', async () => {
    await request(app.getHttpServer())
      .post('/promotions')
      .send({
        capacity: 0,
        startsAt: new Date(Date.now() + 60_000).toISOString(),
        endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      })
      .expect(400);

    expect(savedPromotions).toHaveLength(0);
  });

  afterEach(async () => {
    await app.close();
  });
});
