import type { SetsInput } from '@/entities/exercise';

import type { SavedExercise } from '../api/find-exercise';

/** The saved sets as the text of their fields. */
export function toSetsInput({ sets }: SavedExercise): SetsInput {
  return {
    sets: sets.map(({ id, reps, weight, weightUnit }) => ({
      savedId: id,
      reps: String(reps),
      weight: weight === null ? '' : String(weight).replace('.', ','),
      weightUnit,
    })),
  };
}
