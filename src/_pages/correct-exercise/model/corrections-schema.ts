import { z } from 'zod';

import { MAX_REPS, REPS_MESSAGE, setSchema } from '@/entities/exercise';

/** Without reps nor weight, the set was not done. */
const correctedSetSchema = setSchema
  .extend({
    reps: z
      .string()
      .trim()
      .regex(/^\d*$/, REPS_MESSAGE)
      .transform((text) => (text === '' ? null : Number(text)))
      .pipe(z.number().min(1, REPS_MESSAGE).max(MAX_REPS, REPS_MESSAGE).nullable()),
  })
  .refine(({ reps, weight }) => reps !== null || weight === null, {
    path: ['reps'],
    message: REPS_MESSAGE,
  });

export const correctionsSchema = z.object({ sets: z.array(correctedSetSchema) });

export type CorrectionsValues = z.output<typeof correctionsSchema>;
