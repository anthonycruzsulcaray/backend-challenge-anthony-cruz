import { describe, expect, it, vi } from 'vitest';
import type { ClaimWork } from '../../../../src/domain/claim/entity/claim-work.entity.ts';
import { PostgresClaimWorkRepository } from '../../../../src/infrastructure/repository/postgres-claim-work.repository.ts';

function createRepository() {
  const client = { release: vi.fn() };
  const connect = vi.fn().mockResolvedValue(client);
  const query = {
    reserve: vi.fn().mockResolvedValue({ rows: [] }),
    complete: vi.fn().mockResolvedValue({ rowCount: 1 }),
    retry: vi.fn().mockResolvedValue({ rowCount: 1 }),
    findPromotionForMaintenance: vi.fn().mockResolvedValue({ rows: [] }),
    failExpiredWaitingClaims: vi.fn().mockResolvedValue({ rowCount: 0 }),
    findExpiredQuarantinedClaims: vi.fn().mockResolvedValue({ rows: [] }),
    clearQuarantine: vi.fn().mockResolvedValue({ rowCount: 1 }),
    reassignToNextWaitingClaim: vi.fn().mockResolvedValue({ rowCount: 1 }),
    decrementOccupiedCount: vi.fn().mockResolvedValue({ rowCount: 1 }),
  };
  const transaction = {
    begin: vi.fn().mockResolvedValue(undefined),
    commit: vi.fn().mockResolvedValue(undefined),
    rollback: vi.fn().mockResolvedValue(undefined),
  };
  const repository = new PostgresClaimWorkRepository(
    { conn: vi.fn().mockReturnValue({ connect }) } as never,
    query as never,
    transaction as never,
  );
  return { repository, query, transaction, client };
}

describe('Repositorio PostgreSQL del trabajo de reclamos', () => {
  it('reserva trabajo y devuelve null cuando no hay reclamos pendientes', async () => {
    const { repository, query } = createRepository();
    await expect(repository.reserve()).resolves.toBeNull();
    expect(query.reserve).toHaveBeenCalledWith(expect.any(String));

    query.reserve.mockResolvedValueOnce({
      rows: [{
        uuid: 'claim-1',
        promotion_uuid: 'promotion-1',
        user_uuid: 'user-1',
      }],
    });
    await expect(repository.reserve()).resolves.toMatchObject({
      claimUuid: 'claim-1',
      promotionUuid: 'promotion-1',
      userUuid: 'user-1',
      leaseToken: expect.any(String),
    });
  });

  it('mapea los estados finales, reintenta los errores transitorios y reserva el resultado', async () => {
    const { repository, query } = createRepository();
    const work: ClaimWork = {
      claimUuid: 'claim-1',
      promotionUuid: 'promotion-1',
      userUuid: 'user-1',
      leaseToken: 'lease-1',
    };

    await repository.complete(work, 'CONFIRMED', 600);
    await repository.complete(work, 'REJECTED', 600);
    await repository.retry(work);

    expect(query.complete).toHaveBeenNthCalledWith(
      1,
      'claim-1',
      'lease-1',
      'CONFIRMED',
      600,
    );
    expect(query.complete).toHaveBeenNthCalledWith(
      2,
      'claim-1',
      'lease-1',
      'FAILED',
      600,
    );
    expect(query.retry).toHaveBeenCalledWith('claim-1', 'lease-1');
  });

  it('confirma una transacción de mantenimiento sin promociones pendientes', async () => {
    const { repository, query, transaction, client } = createRepository();

    await expect(repository.maintain()).resolves.toBe(false);
    expect(transaction.begin).toHaveBeenCalledWith(client);
    expect(transaction.commit).toHaveBeenCalledWith(client);
    expect(transaction.rollback).not.toHaveBeenCalled();
    expect(client.release).toHaveBeenCalledOnce();
    expect(query.failExpiredWaitingClaims).not.toHaveBeenCalled();
  });

  it('procesa los vencimientos y libera cupos que no se reasignan', async () => {
    const { repository, query, transaction, client } = createRepository();
    query.findPromotionForMaintenance.mockResolvedValueOnce({
      rows: [{ uuid: 'promotion-1' }],
    });
    query.findExpiredQuarantinedClaims.mockResolvedValueOnce({
      rows: [{ uuid: 'claim-1' }, { uuid: 'claim-2' }],
    });
    query.reassignToNextWaitingClaim
      .mockResolvedValueOnce({ rowCount: 0 })
      .mockResolvedValueOnce({ rowCount: 1 });

    await expect(repository.maintain()).resolves.toBe(true);
    expect(query.failExpiredWaitingClaims).toHaveBeenCalledWith(
      client,
      'promotion-1',
    );
    expect(query.clearQuarantine).toHaveBeenNthCalledWith(1, client, 'claim-1');
    expect(query.clearQuarantine).toHaveBeenNthCalledWith(2, client, 'claim-2');
    expect(query.decrementOccupiedCount).toHaveBeenCalledTimes(1);
    expect(query.decrementOccupiedCount).toHaveBeenCalledWith(
      client,
      'promotion-1',
    );
    expect(transaction.commit).toHaveBeenCalledOnce();
  });

  it('revierte y propaga errores durante el mantenimiento', async () => {
    const { repository, query, transaction, client } = createRepository();
    const error = new Error('Fallo de mantenimiento');
    query.findPromotionForMaintenance.mockRejectedValueOnce(error);

    await expect(repository.maintain()).rejects.toBe(error);
    expect(transaction.rollback).toHaveBeenCalledWith(client);
    expect(transaction.commit).not.toHaveBeenCalled();
    expect(client.release).toHaveBeenCalledOnce();
  });
});
