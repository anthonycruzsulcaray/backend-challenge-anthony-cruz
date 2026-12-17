import { describe, expect, it, vi } from 'vitest';
import { GetClaimUseCase } from '../../../../src/application/use-cases/claim/get-claim.use-case.ts';
import { ProcessClaimWorkUseCase } from '../../../../src/application/use-cases/claim/process-claim-work.use-case.ts';
import { GetPromotionReportUseCase } from '../../../../src/application/use-cases/promotion/get-promotion-report.use-case.ts';

describe('Casos de uso de consulta y trabajo de reclamos', () => {
  it('delega la búsqueda del reclamo al repositorio', async () => {
    const claim = { uuid: 'claim-1' };
    const find = vi.fn().mockResolvedValue(claim);
    const useCase = new GetClaimUseCase({ find } as never);

    await expect(useCase.execute('claim-1')).resolves.toBe(claim);
    expect(find).toHaveBeenCalledWith('claim-1');
  });

  it('delega la consulta del reporte al repositorio', async () => {
    const report = { promotionUuid: 'promotion-1', confirmed: 1 };
    const findReport = vi.fn().mockResolvedValue(report);
    const useCase = new GetPromotionReportUseCase({ findReport } as never);

    await expect(useCase.execute('promotion-1')).resolves.toBe(report);
    expect(findReport).toHaveBeenCalledWith('promotion-1');
  });

  it('devuelve si hay trabajo tras el mantenimiento cuando no hay reclamo pendiente', async () => {
    const repository = {
      maintain: vi.fn().mockResolvedValue(true),
      reserve: vi.fn().mockResolvedValue(null),
      complete: vi.fn(),
      retry: vi.fn(),
    };
    const provider = { confirm: vi.fn() };
    const useCase = new ProcessClaimWorkUseCase(repository, provider as never, 600);

    await expect(useCase.execute()).resolves.toBe(true);
    expect(repository.maintain).toHaveBeenCalledOnce();
    expect(repository.reserve).toHaveBeenCalledOnce();
    expect(provider.confirm).not.toHaveBeenCalled();
  });

  it('confirma y completa un reclamo reservado', async () => {
    const work = {
      claimUuid: 'claim-1',
      promotionUuid: 'promotion-1',
      userUuid: 'user-1',
      leaseToken: 'lease-1',
    };
    const repository = {
      maintain: vi.fn().mockResolvedValue(false),
      reserve: vi.fn().mockResolvedValue(work),
      complete: vi.fn().mockResolvedValue(undefined),
      retry: vi.fn(),
    };
    const provider = { confirm: vi.fn().mockResolvedValue('CONFIRMED') };
    const useCase = new ProcessClaimWorkUseCase(repository, provider as never, 600);

    await expect(useCase.execute()).resolves.toBe(true);
    expect(provider.confirm).toHaveBeenCalledWith({
      claimUuid: work.claimUuid,
      promotionUuid: work.promotionUuid,
      userUuid: work.userUuid,
    });
    expect(repository.complete).toHaveBeenCalledWith(work, 'CONFIRMED', 600);
    expect(repository.retry).not.toHaveBeenCalled();
  });

  it('guarda el rechazo del proveedor en el reclamo', async () => {
    const work = {
      claimUuid: 'claim-1',
      promotionUuid: 'promotion-1',
      userUuid: 'user-1',
      leaseToken: 'lease-1',
    };
    const repository = {
      maintain: vi.fn().mockResolvedValue(false),
      reserve: vi.fn().mockResolvedValue(work),
      complete: vi.fn().mockResolvedValue(undefined),
      retry: vi.fn(),
    };
    const provider = { confirm: vi.fn().mockResolvedValue('REJECTED') };
    const useCase = new ProcessClaimWorkUseCase(repository, provider as never, 600);

    await expect(useCase.execute()).resolves.toBe(true);
    expect(repository.complete).toHaveBeenCalledWith(work, 'REJECTED', 600);
  });
});
