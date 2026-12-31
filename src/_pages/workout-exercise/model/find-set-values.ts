import type { WorkoutSet } from '@/entities/workout';

/** What was done in a completed set, or what is planned for the others. */
export function findSetValues(set: WorkoutSet) {
  const { plannedReps, plannedWeight, weightUnit, completedAt } = set;
  return completedAt === null
    ? { reps: plannedReps, weight: plannedWeight, weightUnit }
    : { reps: set.reps, weight: set.weight, weightUnit };
}
