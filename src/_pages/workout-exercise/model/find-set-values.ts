import type { SetValues } from '@/entities/exercise';
import type { WorkoutSet } from '@/entities/workout';

/** What was done in a completed set, or what is planned for the others. */
export function findSetValues(set: WorkoutSet): SetValues {
  const { plannedReps, plannedDuration, plannedWeight, completedAt } = set;
  const { isToFailure, weightUnit } = set;
  return completedAt === null
    ? {
        reps: plannedReps,
        duration: plannedDuration,
        weight: plannedWeight,
        isToFailure,
        weightUnit,
      }
    : { reps: set.reps, duration: set.duration, weight: set.weight, isToFailure, weightUnit };
}
