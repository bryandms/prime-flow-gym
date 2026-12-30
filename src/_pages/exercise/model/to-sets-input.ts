import type { SetsInput } from '@/entities/exercise';

import type { SavedExercise } from '../api/find-exercise';

/** The saved sets as the text of their fields. */
export function toSetsInput({ weightUnit, sets }: SavedExercise): SetsInput {
  return {
    weightUnit,
    sets: sets.map(({ id, reps, weight }) => ({
      savedId: id,
      reps: String(reps),
      weight: weight === null ? '' : String(weight).replace('.', ','),
    })),
  };
}
