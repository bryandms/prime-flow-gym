import type { SQLiteDatabase } from 'expo-sqlite';

import { addSeconds, runInTransaction } from '@/shared/database';

type AddedTime = { workoutId: string; seconds: number };

/** Negative seconds remove time, down to zero. After the end, the time counts from now. */
export function addTime(database: SQLiteDatabase, { workoutId, seconds }: AddedTime) {
  return moveEnd(database, {
    workoutId,
    end: `max($now, ${addSeconds('max($now, rest_ends_at)', '$seconds')})`,
    parameters: { $seconds: seconds, $now: new Date().toISOString() },
  });
}

/** Counts the rest time of the exercise again from now. */
export function restartRest(database: SQLiteDatabase, workoutId: string) {
  return moveEnd(database, {
    workoutId,
    end: addSeconds(
      '$now',
      'SELECT rest_seconds FROM workout_exercises WHERE id = rest_exercise_id',
    ),
    parameters: { $now: new Date().toISOString() },
  });
}

type EndChange = { workoutId: string; end: string; parameters: Record<string, string | number> };

async function moveEnd(database: SQLiteDatabase, { workoutId, end, parameters }: EndChange) {
  await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workouts SET rest_ends_at = ${end}
       WHERE id = $workoutId AND rest_ends_at IS NOT NULL`,
      { ...parameters, $workoutId: workoutId },
    ),
  );
}
