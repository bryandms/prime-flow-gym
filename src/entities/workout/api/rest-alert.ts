import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction } from '@/shared/database';

const CHANNEL_ID = 'rest-end';

type RunningRest = { exerciseName: string; endsAt: string };

/** Makes the phone sound at the end of the rest, also with the app closed. */
export async function updateRestAlert(database: SQLiteDatabase) {
  const rest = await findRunningRest(database);
  if (rest) await scheduleAlert(rest);
}

export async function createAlertChannel() {
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Fin del descanso',
    importance: AndroidImportance.HIGH,
    enableVibrate: true,
  });
}

// In a transaction of its own, so it never reads a change that is still being saved.
function findRunningRest(database: SQLiteDatabase) {
  return runInTransaction(database, () =>
    database.getFirstAsync<RunningRest>(
      `SELECT workout_exercises.name AS exerciseName, workouts.rest_ends_at AS endsAt
       FROM workouts
       JOIN workout_exercises ON workout_exercises.id = workouts.rest_exercise_id
       WHERE workouts.finished_at IS NULL`,
    ),
  );
}

async function scheduleAlert({ exerciseName, endsAt }: RunningRest) {
  await scheduleNotificationAsync({
    content: { title: 'Descanso terminado', body: exerciseName },
    trigger: {
      type: SchedulableTriggerInputTypes.DATE,
      date: new Date(endsAt),
      channelId: CHANNEL_ID,
      // Android does not delay it to save battery.
      delivery: 'alarmClock',
    },
  });
}
