import { describe, expect, it, vi } from 'vitest';
import { CreateClaimUseCase } from '../../../../src/application/use-cases/claim/create-claim.use-case.ts';
import { Claim } from '../../../../src/domain/claim/entity/claim.entity.ts';
import type { CreateClaimResult } from '../../../../src/domain/claim/entity/create-claim-result.entity.ts';
import type { ClaimRepository } from '../../../../src/domain/claim/repository/claim.repository.ts';

describe('Caso de uso: crear reclamo', () => {
  it.each<CreateClaimResult>([
    {
      kind: 'created',
      claim: Claim.create({
        uuid: 'claim-uuid',
        promotionUuid: 'promotion-uuid',
        userUuid: 'user-uuid',
        status: 'PENDING',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
    },
    { kind: 'promotion-not-found' },
    { kind: 'promotion-not-active' },
    { kind: 'duplicate' },
  ])('conserva el resultado $kind del repositorio', async (result) => {
    const create = vi.fn<ClaimRepository['create']>().mockResolvedValue(result);
    const useCase = new CreateClaimUseCase({
      create,
      find: vi.fn(),
    });

    await expect(useCase.execute('promotion-uuid', 'user-uuid')).resolves.toBe(
      result,
    );
    expect(create).toHaveBeenCalledWith(
      expect.any(String),
      'promotion-uuid',
      'user-uuid',
    );
  });
});
