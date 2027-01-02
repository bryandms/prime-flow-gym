import type { WorkoutExercise } from '@/entities/workout';

/** The unit of every pending set, or undefined if they have different ones. */
export function findPendingUnit({ chosenUnit, sets }: WorkoutExercise) {
  if (chosenUnit !== null) return chosenUnit;

  const pendingSets = sets.filter(({ completedAt }) => completedAt === null);
  const [firstUnit, ...otherUnits] = new Set(pendingSets.map(({ weightUnit }) => weightUnit));
  return otherUnits.length === 0 ? firstUnit : undefined;
}
