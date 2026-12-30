import type { SQLiteDatabase } from 'expo-sqlite';

export type WorkoutInProgress = { id: string; routineName: string };

export function findWorkoutInProgress(database: SQLiteDatabase) {
  return database.getFirstAsync<WorkoutInProgress>(
    'SELECT id, routine_name AS routineName FROM workouts WHERE finished_at IS NULL',
  );
}
