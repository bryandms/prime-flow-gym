import type { WorkoutExercise } from '../api/find-workout';

export type ExerciseStatus = 'pending' | 'inProgress' | 'done';

export function findExerciseStatus(exercise: WorkoutExercise): ExerciseStatus {
  const completedCount = countCompletedSets(exercise);
  if (completedCount === 0) return 'pending';
  return completedCount === exercise.sets.length ? 'done' : 'inProgress';
}

export function countCompletedSets({ sets }: WorkoutExercise) {
  return sets.filter(({ completedAt }) => completedAt !== null).length;
}

export function countDoneExercises(exercises: WorkoutExercise[]) {
  return exercises.filter((exercise) => findExerciseStatus(exercise) === 'done').length;
}
