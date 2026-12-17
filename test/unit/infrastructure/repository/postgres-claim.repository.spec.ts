import { describe, expect, it, vi } from 'vitest';
import { PostgresClaimRepository } from '../../../../src/infrastructure/repository/postgres-claim.repository.ts';

const claimRow = {
  uuid: 'claim-1',
  promotion_uuid: 'promotion-1',
  user_uuid: 'user-1',
  status: 'PENDING' as const,
  created_at: new Date('2026-01-01T00:00:00.000Z'),
};

function createRepository() {
  const client = { release: vi.fn() };
  const connect = vi.fn().mockResolvedValue(client);
  const query = {
    find: vi.fn().mockResolvedValue({ rows: [] }),
    lockPromotion: vi.fn().mockResolvedValue({
      rows: [{
        capacity: '2',
        occupied_count: '0',
        starts_at: new Date('2025-12-31T00:00:00.000Z'),
        ends_at: new Date('2026-01-03T00:00:00.000Z'),
      }],
    }),
    currentTime: vi.fn().mockResolvedValue({
      rows: [{ now: new Date('2026-01-01T00:00:00.000Z') }],
    }),
    insert: vi.fn().mockResolvedValue({ rows: [claimRow] }),
    isPromotionActive: vi.fn().mockResolvedValue({ rows: [{ is_active: true }] }),
    incrementOccupiedCount: vi.fn().mockResolvedValue({ rowCount: 1 }),
  };
  const transaction = {
    begin: vi.fn().mockResolvedValue(undefined),
    commit: vi.fn().mockResolvedValue(undefined),
    rollback: vi.fn().mockResolvedValue(undefined),
  };
  const postgresConfig = {
    conn: vi.fn().mockReturnValue({ connect }),
  };
  const repository = new PostgresClaimRepository(
    postgresConfig as never,
    query as never,
    transaction as never,
  );
  return { repository, query, transaction, client };
}

describe('Repositorio PostgreSQL de reclamos', () => {
  it('mapea un reclamo encontrado y devuelve null cuando no existe', async () => {
    const { repository, query } = createRepository();

    query.find.mockResolvedValueOnce({ rows: [claimRow] });
    const claim = await repository.find('claim-1');
    expect(claim).toMatchObject({
      uuid: 'claim-1',
      promotionUuid: 'promotion-1',
      userUuid: 'user-1',
      status: 'PENDING',
    });
    expect(claim?.createdAt).toEqual(claimRow.created_at);

    await expect(repository.find('missing')).resolves.toBeNull();
  });

  it('revierte y devuelve promoción no encontrada o fuera de vigencia', async () => {
    const missing = createRepository();
    missing.query.lockPromotion.mockResolvedValueOnce({ rows: [] });
    await expect(
      missing.repository.create('claim-1', 'missing', 'user-1'),
    ).resolves.toEqual({ kind: 'promotion-not-found' });
    expect(missing.transaction.rollback).toHaveBeenCalledOnce();
    expect(missing.client.release).toHaveBeenCalledOnce();

    const inactive = createRepository();
    inactive.query.currentTime.mockResolvedValueOnce({
      rows: [{ now: new Date('2025-12-30T00:00:00.000Z') }],
    });
    await expect(
      inactive.repository.create('claim-1', 'promotion-1', 'user-1'),
    ).resolves.toEqual({ kind: 'promotion-not-active' });
    expect(inactive.query.insert).not.toHaveBeenCalled();
    expect(inactive.transaction.rollback).toHaveBeenCalledOnce();
  });

  it.each([true, false])(
    'identifica reclamos duplicados de promociones activas: %s',
    async (isActive) => {
      const { repository, query, transaction, client } = createRepository();
      query.insert.mockResolvedValueOnce({ rows: [] });
      query.isPromotionActive.mockResolvedValueOnce({
        rows: [{ is_active: isActive }],
      });

      await expect(
        repository.create('claim-1', 'promotion-1', 'user-1'),
      ).resolves.toEqual({
        kind: isActive ? 'duplicate' : 'promotion-not-active',
      });
      expect(transaction.rollback).toHaveBeenCalledOnce();
      expect(transaction.commit).not.toHaveBeenCalled();
      expect(client.release).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ['PENDING', '0', 2, true],
    ['WAITING', '2', 2, false],
  ] as const)(
    'crea un reclamo %s y conserva la atomicidad de sus escrituras',
    async (status, occupiedCount, capacity, shouldIncrement) => {
      const { repository, query, transaction, client } = createRepository();
      query.lockPromotion.mockResolvedValueOnce({
        rows: [{
          capacity: String(capacity),
          occupied_count: occupiedCount,
          starts_at: new Date('2025-12-31T00:00:00.000Z'),
          ends_at: new Date('2026-01-03T00:00:00.000Z'),
        }],
      });
      query.insert.mockResolvedValueOnce({
        rows: [{ ...claimRow, status }],
      });

      const result = await repository.create(
        'claim-1',
        'promotion-1',
        'user-1',
      );

      expect(result).toMatchObject({ kind: 'created', claim: { status } });
      expect(query.insert).toHaveBeenCalledWith(
        client,
        'claim-1',
        'promotion-1',
        'user-1',
        status,
      );
      expect(query.incrementOccupiedCount).toHaveBeenCalledTimes(
        shouldIncrement ? 1 : 0,
      );
      expect(transaction.commit).toHaveBeenCalledOnce();
      expect(transaction.rollback).not.toHaveBeenCalled();
      expect(client.release).toHaveBeenCalledOnce();
    },
  );

  it('revierte la transacción y propaga errores de persistencia', async () => {
    const { repository, query, transaction, client } = createRepository();
    const error = new Error('Fallo de persistencia');
    query.lockPromotion.mockRejectedValueOnce(error);

    await expect(
      repository.create('claim-1', 'promotion-1', 'user-1'),
    ).rejects.toBe(error);
    expect(transaction.rollback).toHaveBeenCalledOnce();
    expect(client.release).toHaveBeenCalledOnce();
  });
});
