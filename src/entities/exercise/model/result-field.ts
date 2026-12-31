import type { ExerciseType } from '@/shared/exercise-type';

/** The field with what the sets of that type measure. */
export function findResultField(type: ExerciseType) {
  return type === 'reps' ? 'reps' : 'duration';
}
