import { z } from 'zod';

const setSchema = z.object({
  reps: z.string().transform(Number),
  weight: z.string().transform((text) => (text === '' ? null : Number(text))),
});

export const setsSchema = z.object({ sets: z.array(setSchema) });

export type SetsInput = z.input<typeof setsSchema>;
export type SetsValues = z.output<typeof setsSchema>;
