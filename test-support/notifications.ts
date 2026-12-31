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
type ScheduledAlert = Alert & {
  date: number;
  delivery: DateTriggerInput['delivery'];
  timer: ReturnType<typeof setTimeout>;
};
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
let schedulingAllowed = Promise.resolve();

export async function setNotificationChannelAsync(id: string, channel: Channel) {
  channels.set(id, channel);
  return null;
}

type AlertRequest = NotificationRequestInput & { trigger: DateTriggerInput };

/** Like the library, it accepts a date that has passed, but nothing sounds. */
export async function scheduleNotificationAsync({ content, trigger }: AlertRequest) {
  const turn = schedulingAllowed;
  schedulingAllowed = Promise.resolve();
  await turn;
  const { channelId = '', delivery } = trigger;
  const identifier = String(++lastIdentifier);
  const date = Number(trigger.date);
  if (date < Date.now()) return identifier;

  scheduledAlerts.set(identifier, {
    title: content.title ?? '',
    body: content.body ?? '',
    channel: channels.get(channelId)?.name ?? undefined,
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

export function startWithNotifications() {
  cancelAllScheduledNotificationsAsync();
  channels.clear();
  shownNotifications.clear();
  playedSoundCount = 0;
  schedulingAllowed = Promise.resolve();
}

/** Makes only the next request wait, like a slow phone would, until the returned function is called. */
export function holdScheduling() {
  const { promise, resolve } = Promise.withResolvers<void>();
  schedulingAllowed = promise;
  return resolve;
}

/** With the seconds left as the screen shows them. */
export function listScheduledAlerts() {
  return Array.from(scheduledAlerts.values(), ({ title, body, channel, delivery, date }) => ({
    title,
    body,
    channel,
    delivery,
    secondsLeft: Math.ceil((date - Date.now()) / 1_000),
  }));
}

export function listShownNotifications() {
  return [...shownNotifications.values()];
}

export function countPlayedSounds() {
  return playedSoundCount;
}

/** The app decides only while it is in the foreground. Android does it all otherwise. */
async function deliver(identifier: string) {
  const { title, body, channel } = scheduledAlerts.get(identifier)!;
  scheduledAlerts.delete(identifier);
  const behavior = isAppInForeground() ? await handleNotification() : SHOW_AND_SOUND;
  if (behavior.shouldShowBanner || behavior.shouldShowList) {
    shownNotifications.set(identifier, { title, body, channel });
  }
  if (behavior.shouldPlaySound) playedSoundCount++;
}
