import type { WorkoutExercise } from '@/entities/workout';

/** The unit of every pending set, or undefined if they have different ones. */
export function findPendingUnit({ chosenUnit, sets }: WorkoutExercise) {
  if (chosenUnit !== null) return chosenUnit;

  const pendingSets = sets.filter(({ completedAt }) => completedAt === null);
  const units = new Set(pendingSets.map(({ plannedWeightUnit }) => plannedWeightUnit));
  const [firstUnit, ...otherUnits] = units;
  return otherUnits.length === 0 ? firstUnit : undefined;
}
