import type { SQLiteDatabase } from 'expo-sqlite';

import {
  askForAlertPermission,
  completeStopwatch,
  countSecondsLeft,
  findStopwatch,
  updateRestAlert,
} from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

/** Saves the set with the time done until now. */
export function finishStopwatch(database: SQLiteDatabase, workoutId: string) {
  return finish(database, () => completeStopwatch(database, workoutId));
}

/** Does nothing if the time is not over, because a screen can know an older stopwatch. */
export function finishEndedStopwatch(database: SQLiteDatabase, workoutId: string) {
  return finish(database, async () => {
    const stopwatch = await findStopwatch(database, workoutId);
    const hasEnded = stopwatch !== null && countSecondsLeft(stopwatch) === 0;
    return hasEnded && completeStopwatch(database, workoutId);
  });
}

/** The task returns whether a rest started. */
async function finish(database: SQLiteDatabase, complete: () => Promise<boolean>) {
  const hasRestStarted = await runInTransaction(database, complete);
  updateRestAlert(database);
  if (hasRestStarted) askForAlertPermission(database);
}
