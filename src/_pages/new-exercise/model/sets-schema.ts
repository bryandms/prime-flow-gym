import { z } from 'zod';

import { WEIGHT_UNITS } from '@/entities/exercise';

const REPS_MESSAGE = 'Escribe repeticiones entre 1 y 999.';

const setSchema = z.object({
  reps: z
    .string()
    .trim()
    .regex(/^\d+$/, REPS_MESSAGE)
    .transform(Number)
    .pipe(z.number().min(1, REPS_MESSAGE).max(999, REPS_MESSAGE)),
  weight: z.string().transform((text) => (text === '' ? null : Number(text.replace(',', '.')))),
});

export const setsSchema = z.object({
  weightUnit: z.enum(WEIGHT_UNITS),
  sets: z.array(setSchema).min(1, 'Agrega al menos una serie.'),
});

export type SetsInput = z.input<typeof setsSchema>;
export type SetsValues = z.output<typeof setsSchema>;
