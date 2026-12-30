import type { WorkoutExercise } from '../api/find-workout';

export type ExerciseStatus = 'pending' | 'inProgress';

export function countCompletedSets({ sets }: WorkoutExercise) {
  return sets.filter(({ completedAt }) => completedAt !== null).length;
}

export function findExerciseStatus(exercise: WorkoutExercise): ExerciseStatus {
  return countCompletedSets(exercise) === 0 ? 'pending' : 'inProgress';
}
