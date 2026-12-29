import { z } from 'zod';

export const newRoutineSchema = z.object({
  name: z.string().trim().min(1, 'Escribe un nombre para la rutina.'),
});

export type NewRoutine = z.infer<typeof newRoutineSchema>;
