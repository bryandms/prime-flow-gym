import type { WorkoutExercise } from '../api/find-workout';

export type ExerciseStatus = 'pending' | 'inProgress' | 'done' | 'skipped';

export function findExerciseStatus(exercise: WorkoutExercise): ExerciseStatus {
  if (exercise.incident) return 'skipped';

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

export function countSkippedExercises(exercises: WorkoutExercise[]) {
  return exercises.filter((exercise) => findExerciseStatus(exercise) === 'skipped').length;
}

/** The one with that set. */
export function findExerciseOfSet(exercises: WorkoutExercise[], setId: string) {
  return exercises.find(({ sets }) => sets.some(({ id }) => id === setId));
}

/** The completed sets of all the exercises. */
export function countWorkoutSets(exercises: WorkoutExercise[]) {
  return exercises.reduce((total, exercise) => total + countCompletedSets(exercise), 0);
}
