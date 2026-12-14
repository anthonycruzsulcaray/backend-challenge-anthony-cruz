import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { parse } from 'yaml';
import { PROMOTION_REPOSITORY } from '../src/domain/promotion/repository/promotion.repository.ts';
import { PROMOTION_REPORT_REPOSITORY } from '../src/domain/promotion/repository/promotion-report.repository.ts';
import type { Promotion } from '../src/domain/promotion/entity/promotion.entity.ts';
import { AppModule } from '../src/infrastructure/app.module.ts';
import { ClaimWorker } from '../src/infrastructure/provider/claim-worker.ts';

describe('Controlador de promociones (e2e)', () => {
  let app: INestApplication<App>;
  const savedPromotions: Promotion[] = [];
  const reportRepository = { findReport: vi.fn() };

  beforeEach(async () => {
    savedPromotions.length = 0;
    vi.resetAllMocks();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PROMOTION_REPOSITORY)
      .useValue({
        save: async (promotion: Promotion) => {
          savedPromotions.push(promotion);
        },
      })
      .overrideProvider(PROMOTION_REPORT_REPOSITORY)
      .useValue(reportRepository)
      .overrideProvider(ClaimWorker)
      .useValue({})
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('no expone la ruta raíz predeterminada', () => {
    return request(app.getHttpServer()).get('/').expect(404);
  });

  it('publica el contrato OpenAPI en YAML', async () => {
    const response = await request(app.getHttpServer())
      .get('/openapi.yaml')
      .expect('Content-Type', /application\/yaml/)
      .expect(200);
    const document = parse(response.text);
    expect(document.openapi).toBe('3.0.3');
    expect(Object.keys(document.paths).sort()).toEqual([
      '/claims/{claim_uuid}',
      '/promotions',
      '/promotions/{promotion_uuid}/claims',
      '/promotions/{promotion_uuid}/report',
    ]);
    expect(document.components.schemas.PromotionReport.required).toEqual([
      'promotion_uuid',
      'confirmed',
      'pending',
      'waiting',
      'failed',
      'quarantined',
    ]);
    expect(
      document.paths['/promotions/{promotion_uuid}/claims'].post.responses['409'],
    ).toBeDefined();
  });

  it('no publica una representación JSON del contrato', () => {
    return request(app.getHttpServer()).get('/openapi.json').expect(404);
  });

  it('publica la interfaz Swagger UI y sus recursos locales', async () => {
    const response = await request(app.getHttpServer())
      .get('/docs')
      .expect('Content-Type', /text\/html/)
      .expect(200);
    expect(response.text).toContain("url: '/openapi.yaml'");
    expect(response.text).toContain('validatorUrl: null');
    await request(app.getHttpServer())
      .get('/docs/swagger-ui.css')
      .expect('Content-Type', /text\/css/)
      .expect(200);
    await request(app.getHttpServer())
      .get('/docs/swagger-ui-bundle.js')
      .expect('Content-Type', /application\/javascript/)
      .expect(200);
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
      starts_at: startsAt,
      ends_at: endsAt,
      status: 'SCHEDULED',
    });
    expect(response.body.promotion_uuid).toEqual(expect.any(String));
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

    expect(response.body.starts_at).toBe(new Date(startsAt).toISOString());
    expect(response.body.ends_at).toBe(new Date(endsAt).toISOString());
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

  it('consulta el reporte usando el UUID normalizado', async () => {
    const promotion_uuid = 'c594673e-faa2-4c87-94f8-a207b827a999';
    const report = {
      promotionUuid: promotion_uuid,
      confirmed: 1,
      pending: 2,
      waiting: 3,
      failed: 4,
      quarantined: 1,
    };
    reportRepository.findReport.mockResolvedValue(report);
    await request(app.getHttpServer())
      .get(`/promotions/%20${promotion_uuid}%20/report`)
      .expect(200)
      .expect(({ body }) =>
        expect(body).toEqual({
          promotion_uuid: promotion_uuid,
          confirmed: report.confirmed,
          pending: report.pending,
          waiting: report.waiting,
          failed: report.failed,
          quarantined: report.quarantined,
        }),
      );
    expect(reportRepository.findReport).toHaveBeenCalledWith(promotion_uuid);
  });

  it('valida el UUID del reporte y responde en español si la promoción no existe', async () => {
    await request(app.getHttpServer())
      .get('/promotions/identificador/report')
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toEqual(['Debe ser un UUID válido.']);
      });
    expect(reportRepository.findReport).not.toHaveBeenCalled();

    reportRepository.findReport.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get('/promotions/c594673e-faa2-4c87-94f8-a207b827a999/report')
      .expect(404)
      .expect(({ body }) => {
        expect(body.message).toBe('La promoción no existe.');
      });
  });

  afterEach(async () => {
    await app.close();
  });
});
