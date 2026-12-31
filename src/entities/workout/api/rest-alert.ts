import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  dismissNotificationAsync,
  getAllScheduledNotificationsAsync,
  getNotificationChannelAsync,
  getPermissionsAsync,
  getPresentedNotificationsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  type Notification,
} from 'expo-notifications';
import { getItem, setItem } from 'expo-secure-store';
import type { SQLiteDatabase } from 'expo-sqlite';
import { PermissionsAndroid, Platform } from 'react-native';

import { createTaskQueue } from '@/shared/database';

import { findAlerts, type Alert, type AlertKind } from './find-alerts';

const ALERTS: Record<AlertKind, { title: string; channelId: string; channelName: string }> = {
  setEnd: { title: 'Serie terminada', channelId: 'set-end', channelName: 'Fin de la serie' },
  restEnd: { title: 'Descanso terminado', channelId: 'rest-end', channelName: 'Fin del descanso' },
};
const ANSWERED_KEY = 'notification-permission-answered';
const ANDROID_13 = 33;
// Android only sounds from the default importance up. A blocked channel has none.
const SILENT_IMPORTANCES = [AndroidImportance.NONE, AndroidImportance.MIN, AndroidImportance.LOW];

const runInTurn = createTaskQueue();
const openQuestions = new WeakSet<SQLiteDatabase>();

/**
 * Makes the phone sound at the end of the set of the stopwatch and of the rest, as they are saved now,
 * also with the app closed. Call it after every change that can move or end them. Each update waits
 * for the previous one, so the last one always sees the last change. It never fails: without the
 * sound, the stopwatch and the rest work the same.
 */
export async function updateRestAlert(database: SQLiteDatabase) {
  await runInTurn(database, () => replaceAlerts(database)).catch(() => {});
}

async function replaceAlerts(database: SQLiteDatabase) {
  const alerts = await findAlerts(database);
  await cancelScheduledAlerts();
  const endedAlerts = alerts.filter(({ date }) => hasPassed(date));
  await dismissNotificationsExcept(endedAlerts.map(({ kind }) => kind));

  const nextAlerts = alerts.filter(({ date }) => !hasPassed(date));
  if (nextAlerts.length === 0) return;

  // Without permission it would still sound with the app open.
  const { granted } = await getPermissionsAsync();
  if (!granted) return;

  await createChannels();
  for (const alert of nextAlerts) await scheduleAlert(alert);
}

/**
 * Except those that should have sounded already. The app can save the set of the stopwatch a moment
 * before its alarm rings, and Android forgets the alarms that are cancelled then.
 */
async function cancelScheduledAlerts() {
  const requests = await getAllScheduledNotificationsAsync();
  const nextRequests = requests.filter(({ content }) => !hasPassed(content.data?.date));
  await Promise.all(
    nextRequests.map(({ identifier }) => cancelScheduledNotificationAsync(identifier)),
  );
}

/** The notification of what ended stays until the user sees the set, or continues after the rest. */
async function dismissNotificationsExcept(endedKinds: AlertKind[]) {
  const notifications = await getPresentedNotificationsAsync();
  const seenRequests = notifications
    .map(({ request }) => request)
    .filter(({ content }) => !endedKinds.some((kind) => kind === content.data?.kind));
  await Promise.all(seenRequests.map(({ identifier }) => dismissNotificationAsync(identifier)));
}

function hasPassed(date: unknown) {
  return typeof date === 'string' && Date.parse(date) <= Date.now();
}

/** As the user left it in the settings of the phone. A setting that cannot be read counts as on. */
export async function isAlertSoundOn({ request }: Notification) {
  const { trigger } = request;
  const channelId = trigger && 'channelId' in trigger ? trigger.channelId : null;
  const [permission, channel] = await Promise.all([
    getPermissionsAsync().catch(() => null),
    channelId ? getNotificationChannelAsync(channelId).catch(() => null) : null,
  ]);
  if (permission && !permission.granted) return false;
  return !channel || (channel.sound !== null && !SILENT_IMPORTANCES.includes(channel.importance));
}

/**
 * Call it when a stopwatch or a rest starts. It asks until the user answers once, because the permission looks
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
  await createChannels();
  const hasAnswered = await askForPermission();
  if (hasAnswered) setItem(ANSWERED_KEY, 'true');
  // What sounds can have changed or ended while the question was open.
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

/** Changes nothing if they exist, so the user keeps what they chose in the settings of the phone. */
async function createChannels() {
  for (const { channelId, channelName } of Object.values(ALERTS)) {
    await setNotificationChannelAsync(channelId, {
      name: channelName,
      importance: AndroidImportance.HIGH,
      enableVibrate: true,
    });
  }
}

async function scheduleAlert({ kind, exerciseName, date }: Alert) {
  const { title, channelId } = ALERTS[kind];
  await scheduleNotificationAsync({
    content: { title, body: exerciseName, data: { kind, date } },
    trigger: {
      type: SchedulableTriggerInputTypes.DATE,
      date: new Date(date),
      channelId,
      // Android does not delay it to save battery.
      delivery: 'alarmClock',
    },
  });
}
