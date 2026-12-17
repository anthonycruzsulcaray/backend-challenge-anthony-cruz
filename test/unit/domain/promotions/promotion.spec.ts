import { describe, expect, it } from 'vitest';
import { InvalidPromotionError } from '../../../../src/domain/promotion/errors/invalid-promotion.error.ts';
import { Promotion } from '../../../../src/domain/promotion/entity/promotion.entity.ts';

describe('Promoción', () => {
  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  const startsAt = new Date('2026-01-02T00:00:00.000Z');
  const endsAt = new Date('2026-01-03T00:00:00.000Z');

  it('crea una promoción con capacidad positiva y un período de vigencia válido', () => {
    const promotion = Promotion.create({
      uuid: 'promotion-1',
      capacity: 10,
      startsAt,
      endsAt,
      createdAt,
    });

    expect(promotion.capacity).toBe(10);
    expect(promotion.getStatus(createdAt)).toBe('SCHEDULED');
    expect(promotion.getStatus(startsAt)).toBe('ACTIVE');
    expect(promotion.getStatus(endsAt)).toBe('EXPIRED');
  });

  it('rechaza una capacidad no positiva', () => {
    expect(() =>
      Promotion.create({
        uuid: 'promotion-1',
        capacity: 0,
        startsAt,
        endsAt,
        createdAt,
      }),
    ).toThrow(InvalidPromotionError);
  });

  it('rechaza un identificador vacío y una promoción que ya venció al crearse', () => {
    expect(() =>
      Promotion.create({
        uuid: '  ',
        capacity: 10,
        startsAt,
        endsAt,
        createdAt,
      }),
    ).toThrow('El identificador de la promoción es obligatorio.');

    expect(() =>
      Promotion.create({
        uuid: 'promotion-1',
        capacity: 10,
        startsAt: new Date('2026-01-01T00:00:00.000Z'),
        endsAt: new Date('2026-01-02T00:00:00.000Z'),
        createdAt: new Date('2026-01-02T00:00:00.000Z'),
      }),
    ).toThrow('La fecha de fin de la promoción debe ser futura.');
  });

  it('rechaza un período de vigencia inválido o invertido', () => {
    expect(() =>
      Promotion.create({
        uuid: 'promotion-1',
        capacity: 10,
        startsAt: endsAt,
        endsAt: startsAt,
        createdAt,
      }),
    ).toThrow('La fecha de fin de la promoción debe ser posterior a la de inicio.');

    expect(() =>
      Promotion.create({
        uuid: 'promotion-1',
        capacity: 10,
        startsAt,
        endsAt: new Date('invalid'),
        createdAt,
      }),
    ).toThrow('Las fechas de la promoción deben ser válidas.');
  });
});
