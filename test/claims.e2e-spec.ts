import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { CLAIM_REPOSITORY } from '../src/domain/claim/repository/claim.repository.ts';
import { AppModule } from '../src/infrastructure/app.module.ts';
import { ClaimWorker } from '../src/infrastructure/provider/claim-worker.ts';

describe('Controlador de reclamos (e2e)', () => {
  const promotion_uuid = 'c594673e-faa2-4c87-94f8-a207b827a999';
  const claim_uuid = '7c4219c9-a0d3-4f13-8b79-f14f090c6970';
  const user_uuid = '24aff6bd-d557-49d5-875c-dc3090a8c233';
  const repository = { create: vi.fn(), find: vi.fn() };
  let app: INestApplication;

  beforeEach(async () => {
    vi.resetAllMocks();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CLAIM_REPOSITORY)
      .useValue(repository)
      .overrideProvider(ClaimWorker)
      .useValue({})
      .compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('crea y consulta un reclamo sin esperar al proveedor', async () => {
    const claim = {
      uuid: claim_uuid,
      promotionUuid: promotion_uuid,
      userUuid: user_uuid,
      status: 'PENDING',
      createdAt: new Date('2026-01-01T00:00:00Z'),
    };
    repository.create.mockResolvedValue({ kind: 'created', claim });
    repository.find.mockResolvedValue(claim);

    await request(app.getHttpServer())
      .post(`/promotions/%20${promotion_uuid}%20/claims`)
      .send({ user_uuid })
      .expect(201)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          claim_uuid,
          promotion_uuid,
          status: 'PENDING',
        });
        expect(body).not.toHaveProperty('claimId');
        expect(body).not.toHaveProperty('promotionId');
      });
    expect(repository.create).toHaveBeenCalledWith(
      expect.any(String),
      promotion_uuid,
      user_uuid,
    );
    await request(app.getHttpServer())
      .get(`/claims/%20${claim_uuid}%20`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          claim_uuid,
          promotion_uuid,
          status: 'PENDING',
        });
      });
    expect(repository.find).toHaveBeenCalledWith(claim_uuid);
  });

  it('rechaza solicitudes inválidas sin consultar el repositorio', async () => {
    await request(app.getHttpServer())
      .post(`/promotions/${promotion_uuid}/claims`)
      .send({ user_uuid: ' ' })
      .expect(400)
      .expect(({ body }) => {
        expect(body.statusCode).toBe(400);
        expect(body).not.toHaveProperty('status_code');
      });
    await request(app.getHttpServer())
      .post(`/promotions/${promotion_uuid}/claims`)
      .send({ userId: 'person-1' })
      .expect(400);
    await request(app.getHttpServer())
      .post(`/promotions/${promotion_uuid}/claims`)
      .send({ userUuid: 'person-1' })
      .expect(400);
    await request(app.getHttpServer())
      .post(`/promotions/${promotion_uuid}/claims`)
      .send({ user_uuid: 42 })
      .expect(400);
    for (const invalid of ['persona-123', '24aff6bd-d557-49d5-875c-dc3090a8c23z']) {
      await request(app.getHttpServer())
        .post(`/promotions/${promotion_uuid}/claims`)
        .send({ user_uuid: invalid })
        .expect(400)
        .expect(({ body }) => {
          expect(body.message).toEqual(['user_uuid: Debe ser un UUID válido.']);
        });
    }
    await request(app.getHttpServer())
      .post(`/promotions/${promotion_uuid}/claims`)
      .send([])
      .expect(400);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('rechaza UUID de ruta inválidos sin consultar el repositorio', async () => {
    await request(app.getHttpServer())
      .post('/promotions/identificador/claims')
      .send({ user_uuid })
      .expect(400);
    await request(app.getHttpServer())
      .get('/claims/identificador')
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toEqual(['Debe ser un UUID válido.']);
      });
    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.find).not.toHaveBeenCalled();
  });

  it('valida la longitud original y elimina espacios externos del usuario', async () => {
    await request(app.getHttpServer())
      .post(`/promotions/${promotion_uuid}/claims`)
      .send({ user_uuid: ` ${'a'.repeat(256)}` })
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toEqual([expect.stringContaining('user_uuid:')]);
      });
    expect(repository.create).not.toHaveBeenCalled();

    repository.create.mockResolvedValue({
      kind: 'created',
      claim: {
        uuid: claim_uuid,
        promotionUuid: promotion_uuid,
        status: 'PENDING',
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    });
    await request(app.getHttpServer())
      .post(`/promotions/${promotion_uuid}/claims`)
      .send({ user_uuid: `  ${user_uuid}  ` })
      .expect(201);
    expect(repository.create).toHaveBeenCalledWith(
      expect.any(String),
      promotion_uuid,
      user_uuid,
    );
  });

  it.each([
    ['promotion-not-found', 404, 'La promoción no existe.'],
    ['promotion-not-active', 409, 'La promoción no está vigente.'],
    ['duplicate', 409, 'El usuario ya reclamó esta promoción.'],
  ])('devuelve el error HTTP para %s', async (kind, status, message) => {
    repository.create.mockResolvedValue({ kind });
    await request(app.getHttpServer())
      .post(`/promotions/${promotion_uuid}/claims`)
      .send({ user_uuid })
      .expect(status)
      .expect(({ body }) => {
        expect(body.message).toBe(message);
      });
  });

  it('informa en español cuando el reclamo no existe', async () => {
    repository.find.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get(`/claims/${claim_uuid}`)
      .expect(404)
      .expect(({ body }) => {
        expect(body.message).toBe('El reclamo no existe.');
      });
  });
});
