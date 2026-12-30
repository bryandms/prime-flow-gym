import type { SetsInput } from '@/entities/exercise';
import type { WorkoutSet } from '@/entities/workout';
import { formatWeight } from '@/shared/weight';

/** The planned values of each set as the text of its fields. */
export function toSetsInput(sets: WorkoutSet[]): SetsInput {
  return {
    sets: sets.map(({ plannedReps, plannedWeight, weightUnit }) => ({
      reps: String(plannedReps),
      weight: formatWeight(plannedWeight),
      weightUnit,
    })),
  };
}
