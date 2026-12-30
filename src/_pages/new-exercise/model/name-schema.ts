import { z } from 'zod';

export const nameSchema = z.object({
  name: z.string().trim().min(1, 'Escribe un nombre para el ejercicio.'),
});
