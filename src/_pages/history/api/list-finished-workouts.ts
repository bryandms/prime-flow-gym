import type { SQLiteDatabase } from 'expo-sqlite';

import { addExercises, type FinishedWorkout } from '@/entities/workout';

// The server and the phone write dates differently, so they are not compared as text.
export async function listFinishedWorkouts(database: SQLiteDatabase): Promise<FinishedWorkout[]> {
  const workouts = await database.getAllAsync<Omit<FinishedWorkout, 'exercises'>>(
    `SELECT id, routine_name AS routineName, started_at AS startedAt, finished_at AS finishedAt
     FROM workouts
     WHERE finished_at IS NOT NULL
     ORDER BY julianday(finished_at) DESC, id DESC`,
  );
  return addExercises(database, workouts);
}
