import { countReps, type WorkoutExercise, type WorkoutSet } from '@/entities/workout';
import { formatWeight } from '@/shared/weight';

/** For example, "12 × 20 kg, 10 × 25 kg, 1 serie sin hacer". */
export function describeSets({ sets }: WorkoutExercise) {
  const doneSets = sets.filter(({ completedAt }) => completedAt !== null);
  if (doneSets.length === 0) return 'Sin hacer';

  const notDoneCount = sets.length - doneSets.length;
  return [
    ...doneSets.map(describeDoneSet),
    ...(notDoneCount > 0 ? [describeNotDone(notDoneCount)] : []),
  ].join(', ');
}

function describeDoneSet({ reps, weight, weightUnit }: WorkoutSet) {
  return weight === null ? countReps(reps) : `${reps} × ${formatWeight(weight)} ${weightUnit}`;
}

function describeNotDone(count: number) {
  return count === 1 ? '1 serie sin hacer' : `${count} series sin hacer`;
}
