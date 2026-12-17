import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { createClaimSchema } from '../../../../src/infrastructure/http/validation/create-claim.schema.ts';
import { createPromotionSchema } from '../../../../src/infrastructure/http/validation/create-promotion.schema.ts';
import { ZodValidationPipe } from '../../../../src/infrastructure/http/validation/zod-validation.pipe.ts';

describe('Validación de cuerpos HTTP', () => {
  it('valida el UUID del usuario y elimina espacios externos', () => {
    const pipe = new ZodValidationPipe(createClaimSchema);
    const userUuid = '7c4219c9-a0d3-4f13-8b79-f14f090c6970';

    expect(pipe.transform({ user_uuid: ` ${userUuid} ` })).toEqual({
      user_uuid: userUuid,
    });
    expect(() => pipe.transform({ user_uuid: 'incorrecto' })).toThrow(
      BadRequestException,
    );
    expect(() => pipe.transform({ userUuid })).toThrow(BadRequestException);
  });

  it('acepta timestamps ISO 8601 con zona horaria', () => {
    const pipe = new ZodValidationPipe(createPromotionSchema);
    const body = {
      capacity: 1,
      starts_at: '2026-01-01T00:00:00Z',
      ends_at: '2026-01-02T00:00:00+02:00',
    };

    expect(pipe.transform(body)).toEqual(body);
  });

  it.each([
    ['fecha sin zona horaria', '2026-01-01T00:00:00'],
    ['fecha inválida', '2026-02-30T00:00:00Z'],
    ['texto que no es una fecha', 'mañana'],
  ])('rechaza una %s', (_description, timestamp) => {
    const pipe = new ZodValidationPipe(createPromotionSchema);
    const body = {
      capacity: 1,
      starts_at: timestamp,
      ends_at: '2026-01-02T00:00:00Z',
    };

    expect(() => pipe.transform(body)).toThrow(BadRequestException);
  });

  it('rechaza estructuras y tipos de cuerpo inválidos', () => {
    const pipe = new ZodValidationPipe(createPromotionSchema);

    expect(() => pipe.transform(null)).toThrow(BadRequestException);
    expect(() =>
      pipe.transform({
        capacity: '1',
        starts_at: '2026-01-01T00:00:00Z',
        ends_at: '2026-01-02T00:00:00Z',
      }),
    ).toThrow(BadRequestException);
  });
});
