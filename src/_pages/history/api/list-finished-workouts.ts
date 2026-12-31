import type { SQLiteDatabase } from 'expo-sqlite';

import { addExercises, type FinishedWorkout } from '@/entities/workout';

export const WORKOUTS_PER_PAGE = 20;

type ListOptions = { previousWorkout?: FinishedWorkout; limit?: number };

// The server and the phone write dates differently, so they are not compared as text.
export async function listFinishedWorkouts(
  database: SQLiteDatabase,
  { previousWorkout, limit = WORKOUTS_PER_PAGE }: ListOptions = {},
): Promise<FinishedWorkout[]> {
  const workouts = await database.getAllAsync<Omit<FinishedWorkout, 'exercises'>>(
    `SELECT id, routine_name AS routineName, started_at AS startedAt, finished_at AS finishedAt
     FROM workouts
     WHERE finished_at IS NOT NULL AND deleted_at IS NULL
       AND ($previousId IS NULL
         OR (julianday(finished_at), id) < (julianday($previousFinishedAt), $previousId))
     ORDER BY julianday(finished_at) DESC, id DESC
     LIMIT $limit`,
    {
      $previousFinishedAt: previousWorkout?.finishedAt ?? null,
      $previousId: previousWorkout?.id ?? null,
      $limit: limit,
    },
  );
  return addExercises(database, workouts);
}
