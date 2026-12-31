import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelAllScheduledNotificationsAsync,
  dismissAllNotificationsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';

import { createTaskQueue, runInTransaction } from '@/shared/database';

const CHANNEL_ID = 'rest-end';

type RunningRest = { exerciseName: string; endsAt: string };

const runInTurn = createTaskQueue();

/**
 * Makes the phone sound at the end of the rest as it is saved now, also with the app closed. Call it
 * after every change that can move or end the rest. Each update waits for the previous one, so the
 * last one always sees the last change.
 */
export function updateRestAlert(database: SQLiteDatabase) {
  return runInTurn(database, () => replaceAlert(database));
}

async function replaceAlert(database: SQLiteDatabase) {
  const rest = await findRunningRest(database);
  // These calls do not need the id of the alert, because the app has no other notifications.
  await cancelAllScheduledNotificationsAsync();
  // The notification of a rest that ended stays until the user continues.
  const hasEnded = rest !== null && Date.parse(rest.endsAt) <= Date.now();
  if (hasEnded) return;

  await dismissAllNotificationsAsync();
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
