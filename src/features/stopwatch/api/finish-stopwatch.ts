import type { SQLiteDatabase } from 'expo-sqlite';

import {
  completeStopwatch,
  countSecondsLeft,
  findStopwatch,
  updateRestAlert,
} from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

/** Saves the set with the time done until now. */
export async function finishStopwatch(database: SQLiteDatabase, workoutId: string) {
  await runInTransaction(database, () => completeStopwatch(database, workoutId));
  updateRestAlert(database);
}

/** Does nothing if the time is not over, because a screen can know an older stopwatch. */
export async function finishEndedStopwatch(database: SQLiteDatabase, workoutId: string) {
  await runInTransaction(database, async () => {
    const stopwatch = await findStopwatch(database, workoutId);
    const hasEnded = stopwatch !== null && countSecondsLeft(stopwatch) === 0;
    if (hasEnded) await completeStopwatch(database, workoutId);
  });
  updateRestAlert(database);
}
