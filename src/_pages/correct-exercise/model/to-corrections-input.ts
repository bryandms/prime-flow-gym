import { toSetInput, type SetsInput } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';

/** What was done in each set as the text of its fields, which are empty if it was not done. */
export function toCorrectionsInput({ sets }: WorkoutExercise): SetsInput {
  return {
    sets: sets.map(({ reps, duration, weight, isToFailure, weightUnit }) =>
      toSetInput({ reps, duration, weight, isToFailure, weightUnit }),
    ),
  };
}
