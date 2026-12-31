import type { SQLiteDatabase } from 'expo-sqlite';

import { findStopwatch, updateRestAlert } from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

/** Counts the time left from now. Does nothing if it already runs. */
export async function resumeStopwatch(database: SQLiteDatabase, workoutId: string) {
  await runInTransaction(database, async () => {
    const stopwatch = await findStopwatch(database, workoutId);
    if (!stopwatch || stopwatch.millisecondsLeft === null) return;

    const end = new Date(Date.now() + stopwatch.millisecondsLeft);
    await database.runAsync(
      `UPDATE workouts
       SET stopwatch_ends_at = $endsAt, stopwatch_milliseconds_left = NULL
       WHERE id = $workoutId`,
      { $workoutId: workoutId, $endsAt: end.toISOString() },
    );
  });
  updateRestAlert(database);
}
