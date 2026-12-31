import { describeResult, type WorkoutExercise, type WorkoutSet } from '@/entities/workout';
import { formatWeight } from '@/shared/weight';

/** For example, "12 × 20 kg, fallo: 9 × 30 kg, 1 serie sin hacer" or "1:00, 0:45". */
export function describeSets({ sets }: WorkoutExercise) {
  const doneSets = sets.filter(({ completedAt }) => completedAt !== null);
  if (doneSets.length === 0) return 'Sin hacer';

  const notDoneCount = sets.length - doneSets.length;
  return [
    ...doneSets.map(describeDoneSet),
    ...(notDoneCount > 0 ? [describeNotDone(notDoneCount)] : []),
  ].join(', ');
}

function describeDoneSet(set: WorkoutSet) {
  const values = describeDoneValues(set);
  return set.isToFailure ? `fallo: ${values}` : values;
}

function describeDoneValues(set: WorkoutSet) {
  const { reps, duration, weight, weightUnit } = set;
  if (weight === null) return describeResult(set);

  const result = duration === null ? reps : describeResult(set);
  return `${result} × ${formatWeight(weight)} ${weightUnit}`;
}

function describeNotDone(count: number) {
  return count === 1 ? '1 serie sin hacer' : `${count} series sin hacer`;
}
