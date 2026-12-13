import { z } from 'zod';
import type { CreateClaimBody } from '../dtos/create-claim.body.ts';

export const createClaimSchema: z.ZodType<CreateClaimBody> = z.object({
  user_uuid: z
    .string()
    .max(256)
    .refine((value) => value.trim().length > 0, {
      message: 'Debe ser una cadena no vacía.',
    })
    .transform((value) => value.trim()),
});
