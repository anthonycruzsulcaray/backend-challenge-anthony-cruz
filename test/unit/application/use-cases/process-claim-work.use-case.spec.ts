import { describe, expect, it, vi } from 'vitest';
import { ProcessClaimWorkUseCase } from '../../../../src/application/use-cases/claim/process-claim-work.use-case.ts';

describe('Procesamiento de reclamos', () => {
  it('conserva el reclamo pendiente y programa un reintento si falla el proveedor', async () => {
    const claim = {
      claimUuid: 'claim-1',
      promotionUuid: 'promotion-1',
      userUuid: 'person-1',
      leaseToken: 'lease-1',
    };
    const repository = {
      maintain: vi.fn().mockResolvedValue(false),
      reserve: vi.fn().mockResolvedValue(claim),
      complete: vi.fn(),
      retry: vi.fn().mockResolvedValue(undefined),
    };
    const provider = {
      confirm: vi.fn().mockRejectedValue(new Error('unavailable')),
    };
    const useCase = new ProcessClaimWorkUseCase(repository, provider, 600);

    await expect(useCase.execute()).rejects.toThrow('unavailable');
    expect(repository.retry).toHaveBeenCalledWith(claim);
    expect(repository.complete).not.toHaveBeenCalled();
  });
});
