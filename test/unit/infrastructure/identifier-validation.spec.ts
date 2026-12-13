import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { uuidSchema } from '../../../src/infrastructure/http/validation/uuid.schema.ts';
import { ZodValidationPipe } from '../../../src/infrastructure/http/validation/zod-validation.pipe.ts';

describe('Validación de UUID en solicitudes HTTP', () => {
  const pipe = new ZodValidationPipe(uuidSchema);

  it.each([
    undefined,
    null,
    123,
    '',
    '  ',
    'identificador',
    '7c4219c9a0d34f138b79f14f090c6970',
    '7c4219c9-a0d3-4f13-8b79-f14f090c 6970',
  ])(
    'rechaza valores ausentes, inválidos o que no tienen formato UUID',
    (value) => {
      expect(() => pipe.transform(value)).toThrow(BadRequestException);
    },
  );

  it('acepta un UUID válido', () => {
    const uuid = '7c4219c9-a0d3-4f13-8b79-f14f090c6970';
    expect(pipe.transform(uuid)).toBe(uuid);
  });

  it('elimina los espacios externos antes de validar el UUID', () => {
    const uuid = '7c4219c9-a0d3-4f13-8b79-f14f090c6970';
    expect(pipe.transform(`  ${uuid}  `)).toBe(uuid);
  });
});
