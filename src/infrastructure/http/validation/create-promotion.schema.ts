import { z } from 'zod';
import type { CreatePromotionBody } from '../dtos/create-promotion.body.ts';

const timestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const timestampSchema = z.string().superRefine((value, context) => {
  if (!timestampPattern.test(value)) {
    context.addIssue({
      code: 'custom',
      message:
        'Debe ser una marca de tiempo ISO 8601 con zona horaria (Z o ±HH:MM).',
    });
    return;
  }

  const date = new Date(value);
  const calendarDate = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== value.slice(0, 10)
  ) {
    context.addIssue({
      code: 'custom',
      message: 'Debe ser una marca de tiempo válida.',
    });
  }
});

export const createPromotionSchema: z.ZodType<CreatePromotionBody> = z.object({
  capacity: z.number(),
  starts_at: timestampSchema,
  ends_at: timestampSchema,
});
