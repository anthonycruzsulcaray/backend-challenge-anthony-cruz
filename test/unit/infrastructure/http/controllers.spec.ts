import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { Claim } from '../../../../src/domain/claim/entity/claim.entity.ts';
import { InvalidPromotionError } from '../../../../src/domain/promotion/errors/invalid-promotion.error.ts';
import { ClaimStatusController } from '../../../../src/infrastructure/http/controllers/claim-status.controller.ts';
import { OpenApiController } from '../../../../src/infrastructure/http/controllers/openapi.controller.ts';
import { PromotionsController } from '../../../../src/infrastructure/http/controllers/promotions.controller.ts';
import { openApiYaml } from '../../../../src/infrastructure/http/openapi.document.ts';

describe('Controladores HTTP', () => {
  it('devuelve el estado del reclamo en el contrato HTTP', async () => {
    const claim = Claim.create({
      uuid: 'claim-1',
      promotionUuid: 'promotion-1',
      userUuid: 'user-1',
      status: 'CONFIRMED',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const execute = vi.fn().mockResolvedValue(claim);
    const controller = new ClaimStatusController({ execute } as never);

    await expect(controller.find('claim-1')).resolves.toEqual({
      claimUuid: claim.uuid,
      promotionUuid: claim.promotionUuid,
      status: claim.status,
      createdAt: claim.createdAt.toISOString(),
    });
    expect(execute).toHaveBeenCalledWith('claim-1');
  });

  it('responde con 404 cuando el reclamo no existe', async () => {
    const execute = vi.fn().mockResolvedValue(null);
    const controller = new ClaimStatusController({ execute } as never);

    await expect(controller.find('missing')).rejects.toThrow(
      new NotFoundException('El reclamo no existe.'),
    );
  });

  it('crea y proyecta una promoción al formato de respuesta', async () => {
    const startsAt = new Date('2026-01-01T00:00:00.000Z');
    const endsAt = new Date('2026-01-03T00:00:00.000Z');
    const createdAt = new Date('2026-01-02T00:00:00.000Z');
    const promotion = {
      uuid: 'promotion-1',
      capacity: 4,
      startsAt,
      endsAt,
      createdAt,
      getStatus: vi.fn().mockReturnValue('ACTIVE'),
    };
    const execute = vi.fn().mockResolvedValue(promotion);
    const controller = new PromotionsController(
      { execute } as never,
      {} as never,
      {} as never,
    );

    await expect(
      controller.createPromotion({
        capacity: 4,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
      }),
    ).resolves.toEqual({
      promotionUuid: promotion.uuid,
      capacity: promotion.capacity,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      createdAt: createdAt.toISOString(),
      status: 'ACTIVE',
    });
    expect(execute).toHaveBeenCalledWith({ capacity: 4, startsAt, endsAt });
    expect(promotion.getStatus).toHaveBeenCalledOnce();
  });

  it('mapea los errores de dominio de promoción a HTTP 400 y propaga otros errores', async () => {
    const domainError = new InvalidPromotionError('Capacidad inválida.');
    const createPromotionUseCase = { execute: vi.fn().mockRejectedValue(domainError) };
    const controller = new PromotionsController(
      createPromotionUseCase as never,
      {} as never,
      {} as never,
    );
    const body = {
      capacity: 0,
      starts_at: '2026-01-01T00:00:00.000Z',
      ends_at: '2026-01-03T00:00:00.000Z',
    };

    await expect(controller.createPromotion(body)).rejects.toThrow(
      new BadRequestException('Capacidad inválida.'),
    );

    const unexpectedError = new Error('Error inesperado');
    createPromotionUseCase.execute.mockRejectedValueOnce(unexpectedError);
    await expect(controller.createPromotion(body)).rejects.toBe(unexpectedError);
  });

  it('devuelve el reporte de promoción y responde 404 cuando no existe', async () => {
    const report = { promotionUuid: 'promotion-1', confirmed: 1 };
    const execute = vi.fn().mockResolvedValue(report);
    const controller = new PromotionsController(
      {} as never,
      {} as never,
      { execute } as never,
    );

    await expect(controller.getReport('promotion-1')).resolves.toBe(report);
    expect(execute).toHaveBeenCalledWith('promotion-1');

    execute.mockResolvedValueOnce(null);
    await expect(controller.getReport('missing')).rejects.toThrow(
      new NotFoundException('La promoción no existe.'),
    );
  });

  it('mapea todos los resultados posibles al crear un reclamo', async () => {
    const execute = vi.fn();
    const controller = new PromotionsController(
      {} as never,
      { execute } as never,
      {} as never,
    );
    const body = { user_uuid: 'user-1' };

    execute.mockResolvedValueOnce({
      kind: 'created',
      claim: Claim.create({
        uuid: 'claim-1',
        promotionUuid: 'promotion-1',
        userUuid: 'user-1',
        status: 'PENDING',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
    });
    await expect(controller.createClaim('promotion-1', body)).resolves.toEqual({
      claimUuid: 'claim-1',
      promotionUuid: 'promotion-1',
      status: 'PENDING',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(execute).toHaveBeenCalledWith('promotion-1', 'user-1');

    const failures = [
      ['promotion-not-found', NotFoundException, 'La promoción no existe.'],
      ['promotion-not-active', ConflictException, 'La promoción no está vigente.'],
      ['duplicate', ConflictException, 'El usuario ya reclamó esta promoción.'],
    ] as const;
    for (const [kind, ExceptionType, message] of failures) {
      execute.mockResolvedValueOnce({ kind });
      await expect(controller.createClaim('promotion-1', body)).rejects.toThrow(
        new ExceptionType(message),
      );
    }
  });

  it('sirve la interfaz HTML y la especificación OpenAPI', () => {
    const controller = new OpenApiController();

    expect(controller.getUi()).toContain("url: '/openapi.yaml'");
    expect(controller.getYaml()).toBe(openApiYaml);
  });

  it('sirve los recursos estáticos de Swagger como archivos transmitibles', () => {
    const controller = new OpenApiController();
    const stylesheet = controller.getUiStyles();
    const script = controller.getUiScript();

    expect(stylesheet).toBeInstanceOf(StreamableFile);
    expect(script).toBeInstanceOf(StreamableFile);
    stylesheet.getStream().destroy();
    script.getStream().destroy();
  });
});
