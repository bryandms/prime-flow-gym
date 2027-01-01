import { z } from 'zod';

import { techniqueSchema } from '@/entities/exercise';

/** What the first screen asks for, apart from the type. */
export type ExerciseDetails = z.output<typeof detailsSchema>;

export const detailsSchema = techniqueSchema.extend({
  name: z.string().trim().min(1, 'Escribe un nombre para el ejercicio.'),
});
