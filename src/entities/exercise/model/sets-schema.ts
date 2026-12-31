import { z } from 'zod';

import { WEIGHT_UNITS } from '@/shared/weight';

export const MAX_REPS = 999;
export const MAX_WEIGHT = 999.99;

/** In seconds, like the limits of the server. */
export const MIN_REST = 15;
export const MAX_REST = 600;

export const REPS_MESSAGE = 'Escribe repeticiones entre 1 y 999.';
const WEIGHT_MESSAGE = 'Escribe un peso entre 0,01 y 999,99, o déjalo vacío.';

export const setSchema = z.object({
  /** Only for sets that are already in the database. */
  savedId: z.string().optional(),
  reps: z
    .string()
    .trim()
    .regex(/^\d+$/, REPS_MESSAGE)
    .transform(Number)
    .pipe(z.number().min(1, REPS_MESSAGE).max(MAX_REPS, REPS_MESSAGE)),
  weight: z
    .string()
    .trim()
    .regex(/^(\d+([.,]\d{0,2})?|[.,]\d{1,2})?$/, WEIGHT_MESSAGE)
    .transform((text) => (text === '' ? null : Number(text.replace(',', '.'))))
    .pipe(z.number().min(0.01, WEIGHT_MESSAGE).max(MAX_WEIGHT, WEIGHT_MESSAGE).nullable()),
  weightUnit: z.enum(WEIGHT_UNITS),
});

export const setsSchema = z.object({
  sets: z.array(setSchema).min(1, 'Agrega al menos una serie.'),
  /** Only when configuring an exercise. Null means without rest. */
  restSeconds: z.number().int().min(MIN_REST).max(MAX_REST).nullable().default(null),
});

export type SetsInput = z.input<typeof setsSchema>;
export type SetsValues = z.output<typeof setsSchema>;

export const EMPTY_SET: SetsInput['sets'][number] = { reps: '', weight: '', weightUnit: 'kg' };
