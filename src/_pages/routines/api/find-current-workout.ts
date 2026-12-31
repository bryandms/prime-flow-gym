import type { SQLiteDatabase } from 'expo-sqlite';

import { countSecondsLeft, findWorkoutInProgress } from '@/entities/workout';
import { finishEndedStopwatch } from '@/features/stopwatch';

/** The workout in progress, with the set of a stopwatch that ended while the app was closed. */
export async function findCurrentWorkout(database: SQLiteDatabase) {
  const workout = await findWorkoutInProgress(database);
  const hasEnded = workout?.stopwatch && countSecondsLeft(workout.stopwatch) === 0;
  if (!hasEnded) return workout;

  // If it fails, the screens of the workout try again and say it.
  await finishEndedStopwatch(database, workout.id).catch(() => {});
  return findWorkoutInProgress(database);
}
