import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { PROMOTION_REPOSITORY } from '../src/domain/promotion/repository/promotion.repository.ts';
import type { Promotion } from '../src/domain/promotion/entity/promotion.entity.ts';
import { AppModule } from './../src/infrastructure/app.module.ts';
import { ClaimWorker } from '../src/infrastructure/provider/claim-worker.ts';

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
      .overrideProvider(ClaimWorker)
      .useValue({})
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
      .send({ capacity: 50, starts_at: startsAt, ends_at: endsAt })
      .expect(201);

    expect(response.body).toMatchObject({
      capacity: 50,
      startsAt,
      endsAt,
      status: 'SCHEDULED',
    });
    expect(response.body.promotionUuid).toEqual(expect.any(String));
    expect(response.body).not.toHaveProperty('promotionId');
    expect(savedPromotions).toHaveLength(1);
  });

  it('interpreta los offsets y normaliza las fechas de respuesta a UTC', async () => {
    const startsAt = new Date(Date.now() + 86_400_000 - 18_000_000)
      .toISOString()
      .replace('Z', '-05:00');
    const endsAt = new Date(Date.now() + 172_800_000 - 18_000_000)
      .toISOString()
      .replace('Z', '-05:00');

    const response = await request(app.getHttpServer())
      .post('/promotions')
      .send({ capacity: 50, starts_at: startsAt, ends_at: endsAt })
      .expect(201);

    expect(response.body.startsAt).toBe(new Date(startsAt).toISOString());
    expect(response.body.endsAt).toBe(new Date(endsAt).toISOString());
  });

  it('rechaza fechas sin zona horaria explícita', async () => {
    const startsAt = new Date(Date.now() + 86_400_000)
      .toISOString()
      .replace(/\.\d{3}Z$/, '');
    const endsAt = new Date(Date.now() + 172_800_000).toISOString();

    await request(app.getHttpServer())
      .post('/promotions')
      .send({ capacity: 50, starts_at: startsAt, ends_at: endsAt })
      .expect(400);

    expect(savedPromotions).toHaveLength(0);
  });

  it('rechaza fechas de calendario inexistentes aunque JavaScript las normalice', async () => {
    await request(app.getHttpServer())
      .post('/promotions')
      .send({
        capacity: 50,
        starts_at: '2026-02-31T10:00:00-05:00',
        ends_at: '2026-03-16T10:00:00-05:00',
      })
      .expect(400);

    expect(savedPromotions).toHaveLength(0);
  });

  it('informa los campos inválidos del cuerpo sin guardar la promoción', async () => {
    const response = await request(app.getHttpServer())
      .post('/promotions')
      .send({ capacity: '50', starts_at: null })
      .expect(400);

    expect(response.body.message).toEqual(
      expect.arrayContaining([
        expect.stringContaining('capacity:'),
        expect.stringContaining('starts_at:'),
        expect.stringContaining('ends_at:'),
      ]),
    );
    expect(response.body.message).toEqual(
      expect.arrayContaining([
        'capacity: Entrada inválida: se esperaba número, recibido texto',
      ]),
    );
    expect(savedPromotions).toHaveLength(0);
  });

  it('rechaza un offset de zona horaria inválido', async () => {
    await request(app.getHttpServer())
      .post('/promotions')
      .send({
        capacity: 50,
        starts_at: '2028-02-29T10:00:00+25:00',
        ends_at: '2028-03-01T10:00:00Z',
      })
      .expect(400);

    expect(savedPromotions).toHaveLength(0);
  });

  it('rechaza una promoción que incumple las reglas del dominio', async () => {
    const response = await request(app.getHttpServer())
      .post('/promotions')
      .send({
        capacity: 0,
        starts_at: new Date(Date.now() + 60_000).toISOString(),
        ends_at: new Date(Date.now() + 3_600_000).toISOString(),
      })
      .expect(400);
    expect(response.body.message).toBe(
      'La capacidad de la promoción debe ser un entero positivo.',
    );

    expect(savedPromotions).toHaveLength(0);
  });

  it('rechaza un cuerpo que no sea objeto y los nombres anteriores de solicitud', async () => {
    await request(app.getHttpServer())
      .post('/promotions')
      .send([])
      .expect(400);
    await request(app.getHttpServer())
      .post('/promotions')
      .send({
        capacity: 50,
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
