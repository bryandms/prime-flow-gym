import { z } from 'zod';

import type { ExerciseType } from '@/shared/exercise-type';
import { WEIGHT_UNITS, type WeightUnit } from '@/shared/weight';

import { parseDuration } from './duration-text';

export const MAX_REPS = 999;
export const MAX_WEIGHT = 999.99;

/** In seconds, like the limits of the server. */
export const MIN_DURATION = 1;
export const MAX_DURATION = 35_999;
export const MIN_REST = 15;
export const MAX_REST = 600;

const REPS_MESSAGE = 'Escribe repeticiones entre 1 y 999.';
const DURATION_MESSAGE = 'Escribe un tiempo entre 0:01 y 9:59:59.';
const WEIGHT_MESSAGE = 'Escribe un peso entre 0,01 y 999,99, o déjalo vacío.';

/** The text of the fields of a set. Those that its exercise does not use stay empty. */
export type SetInput = {
  /** Only for sets that are already in the database. */
  savedId?: string;
  reps: string;
  duration: string;
  /** Without reps or time until it is done. Never in cardio. */
  isToFailure: boolean;
  weight: string;
  weightUnit: WeightUnit;
};

export type SetValues = Pick<SetInput, 'savedId' | 'isToFailure' | 'weightUnit'> & {
  /** Null in an exercise measured in time, and when planning a set to failure. */
  reps: number | null;
  /** In seconds. Null in an exercise measured in reps, and when planning a set to failure. */
  duration: number | null;
  weight: number | null;
};

const repsSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, REPS_MESSAGE)
  .transform(Number)
  .pipe(z.number().min(1, REPS_MESSAGE).max(MAX_REPS, REPS_MESSAGE));

const durationSchema = z
  .string()
  .transform(parseDuration)
  .pipe(z.number().min(MIN_DURATION, DURATION_MESSAGE).max(MAX_DURATION, DURATION_MESSAGE));

const weightSchema = z
  .string()
  .trim()
  .regex(/^(\d+([.,]\d{0,2})?|[.,]\d{1,2})?$/, WEIGHT_MESSAGE)
  .transform((text) => (text === '' ? null : Number(text.replace(',', '.'))))
  .pipe(z.number().min(0.01, WEIGHT_MESSAGE).max(MAX_WEIGHT, WEIGHT_MESSAGE).nullable());

const unusedSchema = z.string().transform(() => null);

const commonFields = {
  savedId: z.string().optional(),
  isToFailure: z.boolean(),
  weightUnit: z.enum(WEIGHT_UNITS),
};

const repsSetSchema = z.object({
  ...commonFields,
  reps: repsSchema,
  duration: unusedSchema,
  weight: weightSchema,
});

const timeSetSchema = z.object({
  ...commonFields,
  reps: unusedSchema,
  duration: durationSchema,
  weight: weightSchema,
});

const cardioSetSchema = z.object({
  ...commonFields,
  reps: unusedSchema,
  duration: durationSchema,
  weight: unusedSchema,
});

const setToFailureSchema = z.object({
  ...commonFields,
  isToFailure: z.literal(true),
  reps: unusedSchema,
  duration: unusedSchema,
  weight: weightSchema,
});

const withTarget = { isToFailure: z.literal(false) };

export type SetSchema = z.ZodType<SetValues, SetInput>;

/** What was done in a set of each type, which always has a result. */
export const doneSetSchemas: Record<ExerciseType, SetSchema> = {
  reps: repsSetSchema,
  time: timeSetSchema,
  cardio: cardioSetSchema,
};

/** What is planned for a set of each type. */
export const plannedSetSchemas: Record<ExerciseType, SetSchema> = {
  reps: z.discriminatedUnion('isToFailure', [repsSetSchema.extend(withTarget), setToFailureSchema]),
  time: z.discriminatedUnion('isToFailure', [timeSetSchema.extend(withTarget), setToFailureSchema]),
  cardio: cardioSetSchema,
};

export function createSetsSchema(setSchema: SetSchema) {
  return z.object({
    sets: z.array(setSchema).min(1, 'Agrega al menos una serie.'),
    /** Only when configuring an exercise. Null means without rest. */
    restSeconds: z.number().int().min(MIN_REST).max(MAX_REST).nullable().default(null),
  });
}

export type SetsInput = z.input<ReturnType<typeof createSetsSchema>>;
export type SetsValues = z.output<ReturnType<typeof createSetsSchema>>;

export const EMPTY_SET: SetInput = {
  reps: '',
  duration: '',
  isToFailure: false,
  weight: '',
  weightUnit: 'kg',
};
