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
import { getItem, setItem } from 'expo-secure-store';
import type { SQLiteDatabase } from 'expo-sqlite';
import { PermissionsAndroid, Platform } from 'react-native';

import { createTaskQueue, runInTransaction } from '@/shared/database';

const CHANNEL_ID = 'rest-end';
const ANSWERED_KEY = 'notification-permission-answered';
const ANDROID_13 = 33;
// Android only sounds from the default importance up. A blocked channel has none.
const SILENT_IMPORTANCES = [AndroidImportance.NONE, AndroidImportance.MIN, AndroidImportance.LOW];

type RunningRest = { exerciseName: string; endsAt: string };

const runInTurn = createTaskQueue();
const openQuestions = new WeakSet<SQLiteDatabase>();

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

/** As the user left it in the settings of the phone. A setting that cannot be read counts as on. */
export async function isAlertSoundOn() {
  const [permission, channel] = await Promise.all([
    getPermissionsAsync().catch(() => null),
    getNotificationChannelAsync(CHANNEL_ID).catch(() => null),
  ]);
  if (permission && !permission.granted) return false;
  return !channel || (channel.sound !== null && !SILENT_IMPORTANCES.includes(channel.importance));
}

/**
 * Call it when a rest starts. It asks until the user answers once, because the permission looks
 * denied before asking too. It never fails, like the update.
 */
export async function askForAlertPermission(database: SQLiteDatabase) {
  if (openQuestions.has(database)) return;

  openQuestions.add(database);
  await askUnlessAnswered(database).catch(() => {});
  openQuestions.delete(database);
}

async function askUnlessAnswered(database: SQLiteDatabase) {
  const isNeverAsked = Platform.OS === 'android' && Number(Platform.Version) < ANDROID_13;
  if (isNeverAsked || getItem(ANSWERED_KEY) !== null) return;

  // Android does not show the question without a channel.
  await createChannel();
  const hasAnswered = await askForPermission();
  if (hasAnswered) setItem(ANSWERED_KEY, 'true');
  // The rest can have changed or ended while the question was open.
  await updateRestAlert(database);
}

/** Returns whether the user answered. On Android, they can also close the question. */
async function askForPermission() {
  if (Platform.OS !== 'android') {
    await requestPermissionsAsync();
    return true;
  }
  // Not with expo-notifications, whose reply is the same after going back as after refusing.
  const reply = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS');
  // Also the reply when the user blocked it for good, and then Android shows no question.
  return reply !== PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN;
}

/** Changes nothing if it exists, so the user keeps what they chose in the settings of the phone. */
async function createChannel() {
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
  await createChannel();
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
