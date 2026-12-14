import { describe, expect, it } from 'vitest';
import { Claim } from '../../../../src/domain/claim/entity/claim.entity.ts';

describe('Reclamo', () => {
  it('crea una entidad con los datos del reclamo', () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const claim = Claim.create({
      uuid: 'claim-1',
      promotionUuid: 'promotion-1',
      userUuid: 'user-1',
      status: 'WAITING',
      createdAt,
    });

    expect(claim).toBeInstanceOf(Claim);
    expect(claim).toMatchObject({
      uuid: 'claim-1',
      promotionUuid: 'promotion-1',
      userUuid: 'user-1',
      status: 'WAITING',
    });
    expect(claim.createdAt).toEqual(createdAt);
    expect(claim.createdAt).not.toBe(createdAt);
  });
});
