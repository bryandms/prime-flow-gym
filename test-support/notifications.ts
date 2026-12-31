/**
 * Replaces expo-notifications, whose native modules do not exist in Jest, with what it does on
 * Android. Only what the app uses is covered.
 */
import type {
  AndroidImportance,
  DateTriggerInput,
  NotificationChannelInput,
  NotificationBehavior,
  NotificationRequestInput,
} from 'expo-notifications';

import { isAppInForeground } from './app-state';

export { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
export { SchedulableTriggerInputTypes } from 'expo-notifications/build/Notifications.types';

type Alert = { title: string; body: string; channel?: string };
type ScheduledAlert = Omit<Alert, 'channel'> & {
  channelId: string;
  date: number;
  delivery: DateTriggerInput['delivery'];
  timer: ReturnType<typeof setTimeout>;
};
type Answer = 'accepted' | 'refused' | 'dismissed';
type Channel = NotificationChannelInput & { importance: AndroidImportance };

const SHOW_AND_SOUND: NotificationBehavior = {
  shouldShowBanner: true,
  shouldShowList: true,
  shouldPlaySound: true,
  shouldSetBadge: true,
};

const channels = new Map<string, Channel>();
const scheduledAlerts = new Map<string, ScheduledAlert>();
const shownNotifications = new Map<string, Alert>();
// The library does this too in the foreground, until the app says otherwise.
let handleNotification: () => Promise<NotificationBehavior> = async () => SHOW_AND_SOUND;
let playedSoundCount = 0;
let lastIdentifier = 0;
let isAllowed = true;
let requestCount = 0;
let canAskAgain = true;
let answerRequest: ((answer: Answer) => void) | undefined;
let isBroken = false;
let schedulingAllowed = Promise.resolve();

export async function setNotificationChannelAsync(id: string, channel: Channel) {
  // Only the name of an existing one can change. The rest belongs to the user.
  channels.set(id, { sound: 'default', ...channel, ...channels.get(id), name: channel.name });
  return null;
}

/** Like the library, a channel without sound has null, and a blocked one the importance NONE. */
export async function getNotificationChannelAsync(id: string) {
  failIfBroken();
  return channels.get(id) ?? null;
}

/** Before asking, Android already says that it is denied, and that the app can ask. */
export async function getPermissionsAsync() {
  failIfBroken();
  return { granted: isAllowed, canAskAgain, status: isAllowed ? 'granted' : 'denied' };
}

/**
 * The question stays open until the test answers it. Android does not show it without a channel.
 * After a question closed without an answer, the library says that it cannot ask again, but Android
 * does show the next one.
 */
export async function requestPermissionsAsync() {
  failIfBroken();
  if (!isAllowed && channels.size > 0) {
    requestCount++;
    const answer = await new Promise<Answer>((resolve) => {
      answerRequest = resolve;
    });
    isAllowed = answer === 'accepted';
    canAskAgain = answer !== 'dismissed';
  }
  return getPermissionsAsync();
}

type AlertRequest = NotificationRequestInput & { trigger: DateTriggerInput };

/** Like the library, it accepts a date that has passed, but nothing sounds. */
export async function scheduleNotificationAsync({ content, trigger }: AlertRequest) {
  const turn = schedulingAllowed;
  schedulingAllowed = Promise.resolve();
  await turn;
  failIfBroken();
  const { channelId = '', delivery } = trigger;
  const identifier = String(++lastIdentifier);
  const date = Number(trigger.date);
  if (date < Date.now()) return identifier;

  scheduledAlerts.set(identifier, {
    title: content.title ?? '',
    body: content.body ?? '',
    channelId,
    date,
    delivery,
    timer: setTimeout(() => deliver(identifier), date - Date.now()),
  });
  return identifier;
}

export async function cancelAllScheduledNotificationsAsync() {
  scheduledAlerts.forEach(({ timer }) => clearTimeout(timer));
  scheduledAlerts.clear();
}

export async function dismissAllNotificationsAsync() {
  shownNotifications.clear();
}

type Handler = { handleNotification: () => Promise<NotificationBehavior> };

export function setNotificationHandler(handler: Handler) {
  handleNotification = handler.handleNotification;
}

/** Allowed from the start, like before Android 13, unless the test says otherwise. */
export function startWithNotifications(permission = { isAllowed: true }) {
  isAllowed = permission.isAllowed;
  requestCount = 0;
  canAskAgain = true;
  isBroken = false;
  answerRequest = undefined;
  cancelAllScheduledNotificationsAsync();
  channels.clear();
  shownNotifications.clear();
  playedSoundCount = 0;
  schedulingAllowed = Promise.resolve();
}

/** What the user does in the Android settings of the app. */
export function turnOffNotifications() {
  isAllowed = false;
}

/** What the user changes in the Android settings of every channel. */
export function changeChannels(changes: Partial<Pick<Channel, 'importance' | 'sound'>>) {
  channels.forEach((channel, id) => channels.set(id, { ...channel, ...changes }));
}

/** Makes asking, scheduling and reading the settings fail, until the returned function is called. */
export function breakNotifications() {
  isBroken = true;
  return () => {
    isBroken = false;
  };
}

/** Makes only the next request wait, like a slow phone would, until the returned function is called. */
export function holdScheduling() {
  const { promise, resolve } = Promise.withResolvers<void>();
  schedulingAllowed = promise;
  return resolve;
}

/** With the seconds left as the screen shows them. */
export function listScheduledAlerts() {
  return Array.from(scheduledAlerts.values(), ({ title, body, channelId, delivery, date }) => ({
    title,
    body,
    channel: findChannelName(channelId),
    delivery,
    secondsLeft: Math.ceil((date - Date.now()) / 1_000),
  }));
}

export function listShownNotifications() {
  return [...shownNotifications.values()];
}

export function countPermissionRequests() {
  return requestCount;
}

export function answerPermissionRequest(answer: Answer) {
  if (!answerRequest) throw new Error('The app did not ask for permission.');
  answerRequest(answer);
}

export function countPlayedSounds() {
  return playedSoundCount;
}

function failIfBroken() {
  if (isBroken) throw new Error('Failed to schedule the notification.');
}

function findChannelName(id: string) {
  return channels.get(id)?.name ?? undefined;
}

/** The app decides only while it is in the foreground. Android does it all otherwise. */
async function deliver(identifier: string) {
  const { title, body, channelId } = scheduledAlerts.get(identifier)!;
  scheduledAlerts.delete(identifier);
  const behavior = isAppInForeground() ? await handleNotification() : SHOW_AND_SOUND;
  if (behavior.shouldShowBanner || behavior.shouldShowList) {
    shownNotifications.set(identifier, { title, body, channel: findChannelName(channelId) });
  }
  if (behavior.shouldPlaySound) playedSoundCount++;
}
