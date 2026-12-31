import type { SQLiteDatabase } from 'expo-sqlite';

import { findStopwatch, updateRestAlert } from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

/** Keeps the time left. Does nothing at the end, when the set is about to be saved. */
export async function pauseStopwatch(database: SQLiteDatabase, workoutId: string) {
  await runInTransaction(database, async () => {
    const stopwatch = await findStopwatch(database, workoutId);
    if (!stopwatch?.endsAt) return;

    const millisecondsLeft = Date.parse(stopwatch.endsAt) - Date.now();
    if (millisecondsLeft <= 0) return;

    await database.runAsync(
      `UPDATE workouts
       SET stopwatch_ends_at = NULL, stopwatch_milliseconds_left = $millisecondsLeft
       WHERE id = $workoutId`,
      { $workoutId: workoutId, $millisecondsLeft: millisecondsLeft },
    );
  });
  updateRestAlert(database);
}
