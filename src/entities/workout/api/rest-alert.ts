import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelAllScheduledNotificationsAsync,
  dismissAllNotificationsAsync,
  getNotificationChannelAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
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
 * last one always sees the last change. It never fails: without the sound, the rest works the same.
 */
export async function updateRestAlert(database: SQLiteDatabase) {
  await runInTurn(database, () => replaceAlert(database)).catch(() => {});
}

async function replaceAlert(database: SQLiteDatabase) {
  const rest = await findRunningRest(database);
  // These calls do not need the id of the alert, because the app has no other notifications.
  await cancelAllScheduledNotificationsAsync();
  // The notification of a rest that ended stays until the user continues.
  const hasEnded = rest !== null && Date.parse(rest.endsAt) <= Date.now();
  if (hasEnded) return;

  await dismissAllNotificationsAsync();
  if (!rest) return;

  // Without permission it would still sound with the app open.
  const { granted } = await getPermissionsAsync();
  if (granted) await scheduleAlert(rest);
}

/** Call it when a rest starts. It never fails, like the update. */
export async function askForAlertPermission(database: SQLiteDatabase) {
  await askOnce(database).catch(() => {});
}

// The channel shows that it already asked, because the permission looks denied before asking too.
async function askOnce(database: SQLiteDatabase) {
  if (await getNotificationChannelAsync(CHANNEL_ID)) return;

  // Before the question, which Android does not show without a channel.
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Fin del descanso',
    importance: AndroidImportance.HIGH,
    enableVibrate: true,
  });
  await requestPermissionsAsync();
  // The rest can have changed or ended while the question was open.
  await updateRestAlert(database);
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
