import type { SetsInput } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';
import { formatWeight } from '@/shared/weight';

/** What was done in each set as the text of its fields, which are empty if it was not done. */
export function toSetsInput({ sets }: WorkoutExercise): SetsInput {
  return {
    sets: sets.map(({ id, reps, weight, weightUnit }) => ({
      savedId: id,
      reps: reps === null ? '' : String(reps),
      weight: formatWeight(weight),
      weightUnit,
    })),
  };
}
