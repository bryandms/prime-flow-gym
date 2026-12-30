import { z } from 'zod';

export const routineSchema = z.object({
  name: z.string().trim().min(1, 'Escribe un nombre para la rutina.'),
  isAvailable: z.boolean(),
});

export type RoutineValues = z.infer<typeof routineSchema>;
