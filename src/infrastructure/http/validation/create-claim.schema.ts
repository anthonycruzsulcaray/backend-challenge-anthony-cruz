import { z } from 'zod';
import type { CreateClaimBody } from '../dtos/create-claim.body.ts';
import { uuidSchema } from './uuid.schema.ts';

export const createClaimSchema: z.ZodType<CreateClaimBody> = z.object({
  user_uuid: uuidSchema,
});
