import { z } from 'zod';

export const uuidSchema = z
  .string()
  .trim()
  .pipe(z.uuid({ error: 'Debe ser un UUID válido.' }));
