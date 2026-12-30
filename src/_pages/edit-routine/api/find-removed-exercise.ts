import type { SQLiteDatabase } from 'expo-sqlite';

export type RemovedExercise = { id: string; name: string };

export function findRemovedExercise(database: SQLiteDatabase, routineExerciseId: string) {
  return database.getFirstAsync<RemovedExercise>(
    `SELECT routine_exercises.id, exercises.name
     FROM routine_exercises
     JOIN exercises ON exercises.id = routine_exercises.exercise_id
     WHERE routine_exercises.id = ? AND routine_exercises.deleted_at IS NOT NULL`,
    [routineExerciseId],
  );
}
