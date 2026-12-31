import { z } from 'zod';

import { doneSetSchemas, type SetInput, type SetValues } from '@/entities/exercise';
import type { ExerciseType } from '@/shared/exercise-type';

export function createCorrectionsSchema(type: ExerciseType) {
  return z.object({ sets: z.array(createCorrectedSetSchema(type)) });
}

export type CorrectionsValues = z.output<ReturnType<typeof createCorrectionsSchema>>;

/** With every field empty, the set was not done. */
function createCorrectedSetSchema(type: ExerciseType) {
  return z.custom<SetInput>().transform((set, context): SetValues => {
    const { reps, duration, weight, isToFailure, weightUnit } = set;
    const isDone = [reps, duration, weight].some((text) => text.trim() !== '');
    if (!isDone) return { reps: null, duration: null, weight: null, isToFailure, weightUnit };

    const result = doneSetSchemas[type].safeParse(set);
    if (result.success) return result.data;
    result.error.issues.forEach(({ path, message }) =>
      context.addIssue({ code: 'custom', path, message }),
    );
    return z.NEVER;
  });
}
