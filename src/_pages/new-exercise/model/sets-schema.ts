import { z } from 'zod';

import { WEIGHT_UNITS } from '@/entities/exercise';

const setSchema = z.object({
  reps: z.string().transform(Number),
  weight: z.string().transform((text) => (text === '' ? null : Number(text))),
});

export const setsSchema = z.object({
  weightUnit: z.enum(WEIGHT_UNITS),
  sets: z.array(setSchema),
});

export type SetsInput = z.input<typeof setsSchema>;
export type SetsValues = z.output<typeof setsSchema>;
