import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { Pool } from 'pg';
import { PROMOTION_REPOSITORY } from './../src/application/use-cases/create-promotion.use-case.js';
import type { Promotion } from './../src/domain/promotions/promotion.js';
import { AppModule } from './../src/infrastructure/app.module.js';
import { POSTGRES_POOL } from './../src/infrastructure/persistence/postgres/postgres.constants.js';

describe('Controlador de promociones (e2e)', () => {
  let app: INestApplication<App>;
  let postgresPool: Pool;
  const savedPromotions: Promotion[] = [];

  beforeEach(async () => {
    savedPromotions.length = 0;
    postgresPool = new Pool();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(POSTGRES_POOL)
      .useValue(postgresPool)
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
    return request(app.getHttpServer())
      .get('/')
      .expect(404);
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

  it('rechaza los datos de promoción no válidos', async () => {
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
