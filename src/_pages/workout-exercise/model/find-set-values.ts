import type { SetValues } from '@/entities/exercise';
import type { WorkoutSet } from '@/entities/workout';

/** What was done in a completed set, or what is planned for the others. */
export function findSetValues(set: WorkoutSet): SetValues {
  const { plannedReps, plannedDuration, plannedWeight, plannedWeightUnit } = set;
  const { isToFailure, weightUnit, completedAt } = set;
  return completedAt === null
    ? {
        reps: plannedReps,
        duration: plannedDuration,
        weight: plannedWeight,
        isToFailure,
        weightUnit: plannedWeightUnit,
      }
    : { reps: set.reps, duration: set.duration, weight: set.weight, isToFailure, weightUnit };
}
