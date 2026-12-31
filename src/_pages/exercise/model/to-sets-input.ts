import type { SetsInput } from '@/entities/exercise';
import { formatWeight } from '@/shared/weight';

import type { SavedExercise } from '../api/find-exercise';

/** The saved sets as the text of their fields, and the rest time. */
export function toSetsInput({ sets, restSeconds }: SavedExercise): SetsInput {
  return {
    sets: sets.map(({ id, reps, weight, weightUnit }) => ({
      savedId: id,
      reps: String(reps),
      weight: formatWeight(weight),
      weightUnit,
    })),
    restSeconds,
  };
}
