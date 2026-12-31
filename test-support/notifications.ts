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
import { PermissionsAndroid, Platform } from 'react-native';

import { isAppInForeground } from './app-state';

export { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
export { SchedulableTriggerInputTypes } from 'expo-notifications/build/Notifications.types';

type Alert = { title: string; body: string; channel?: string };
type AlertData = NotificationRequestInput['content']['data'];
type ShownNotification = Alert & { data: AlertData };
type ScheduledAlert = Omit<Alert, 'channel'> & {
  channelId: string;
  date: number;
  delivery: DateTriggerInput['delivery'];
  data: AlertData;
  timer: ReturnType<typeof setTimeout>;
};
type Answer = 'accepted' | 'refused' | 'dismissed' | 'dismissedAsDenied';
type Channel = NotificationChannelInput & { importance: AndroidImportance };

const SHOW_AND_SOUND: NotificationBehavior = {
  shouldShowBanner: true,
  shouldShowList: true,
  shouldPlaySound: true,
  shouldSetBadge: true,
};

/**
 * What Android returns after the question. Going back returns nothing, as seen on a Samsung with
 * Android 17. Android asks to explain the permission only after the user refused it.
 */
const ANDROID_REPLIES: Record<Answer, { results: string[]; showsRationale: boolean }> = {
  accepted: { results: ['granted'], showsRationale: false },
  refused: { results: ['denied'], showsRationale: true },
  dismissed: { results: [], showsRationale: false },
  dismissedAsDenied: { results: ['denied'], showsRationale: false },
};

const channels = new Map<string, Channel>();
const scheduledAlerts = new Map<string, ScheduledAlert>();
const shownNotifications = new Map<string, ShownNotification>();
// The library does this too in the foreground, until the app says otherwise.
let handleNotification: Handler['handleNotification'] = async () => SHOW_AND_SOUND;
let playedSoundCount = 0;
let lastIdentifier = 0;
let isAllowed = true;
let requestCount = 0;
let answerRequest: ((answer: Answer) => void) | undefined;
let isBroken = false;
let schedulingAllowed = Promise.resolve();
let alarmDelay = 0;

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

/** Before asking, Android already says that it is denied. */
export async function getPermissionsAsync() {
  failIfBroken();
  return { granted: isAllowed, status: isAllowed ? 'granted' : 'denied' };
}

/** Only for iOS, where the system shows the question once and it cannot be closed. */
export async function requestPermissionsAsync() {
  failIfBroken();
  if (Platform.OS !== 'ios') throw new Error('On Android, its reply hides a closed question.');
  if (!isAllowed) isAllowed = (await showQuestion()) === 'accepted';
  return getPermissionsAsync();
}

/**
 * Replaces the request of React Native, following its PermissionsModule. Android does not show the
 * question without a channel.
 */
async function requestAndroidPermission() {
  failIfBroken();
  const { GRANTED, DENIED, NEVER_ASK_AGAIN } = PermissionsAndroid.RESULTS;
  if (Platform.OS !== 'android') return DENIED;
  if (isAllowed) return GRANTED;
  if (channels.size === 0) return NEVER_ASK_AGAIN;

  const { results, showsRationale } = ANDROID_REPLIES[await showQuestion()];
  isAllowed = results[0] === 'granted';
  if (isAllowed) return GRANTED;
  return showsRationale ? DENIED : NEVER_ASK_AGAIN;
}

/** Stays open until the test answers it. */
function showQuestion() {
  requestCount++;
  return new Promise<Answer>((resolve) => {
    answerRequest = resolve;
  });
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
    data: content.data,
    timer: setTimeout(() => deliver(identifier), date - Date.now() + alarmDelay),
  });
  return identifier;
}

/** An alarm stays here until it rings, also when Android is late. Cancelled then, it never sounds. */
export async function getAllScheduledNotificationsAsync() {
  return Array.from(scheduledAlerts, ([identifier, { data }]) => ({
    identifier,
    content: { data },
  }));
}

export async function cancelScheduledNotificationAsync(identifier: string) {
  clearTimeout(scheduledAlerts.get(identifier)?.timer);
  scheduledAlerts.delete(identifier);
}

export async function getPresentedNotificationsAsync() {
  return Array.from(shownNotifications, ([identifier, { data }]) => ({
    request: { identifier, content: { data } },
  }));
}

export async function dismissNotificationAsync(identifier: string) {
  shownNotifications.delete(identifier);
}

/** The part that the app reads. On Android, the trigger has the channel. */
type DeliveredNotification = { request: { trigger: { channelId: string } } };
type Handler = {
  handleNotification: (notification: DeliveredNotification) => Promise<NotificationBehavior>;
};

export function setNotificationHandler(handler: Handler) {
  handleNotification = handler.handleNotification;
}

type Phone = { isAllowed?: boolean; system?: 'android' | 'ios'; androidVersion?: number };

/** `androidVersion` is the API level: 33 is Android 13, the first one that asks. */
export function startWithNotifications(phone: Phone = {}) {
  const { system = 'android', androidVersion = 37 } = phone;
  jest.replaceProperty(Platform, 'OS', system);
  jest.spyOn(Platform, 'Version', 'get').mockReturnValue(androidVersion);
  jest
    .spyOn(PermissionsAndroid, 'request')
    .mockClear()
    .mockImplementation(requestAndroidPermission);
  isAllowed = phone.isAllowed ?? true;
  requestCount = 0;
  isBroken = false;
  answerRequest = undefined;
  scheduledAlerts.forEach(({ timer }) => clearTimeout(timer));
  scheduledAlerts.clear();
  channels.clear();
  shownNotifications.clear();
  playedSoundCount = 0;
  schedulingAllowed = Promise.resolve();
  alarmDelay = 0;
}

/** What the user does in the Android settings of the app. */
export function turnOffNotifications() {
  isAllowed = false;
}

type ChannelChanges = Partial<Pick<Channel, 'importance' | 'sound'>>;

/** What the user changes in the Android settings of every channel. */
export function changeChannels(changes: ChannelChanges) {
  channels.forEach((channel) => changeChannel(String(channel.name), changes));
}

export function changeChannel(name: string, changes: ChannelChanges) {
  channels.forEach((channel, id) => {
    if (channel.name === name) channels.set(id, { ...channel, ...changes });
  });
}

/** Makes the next alarms ring that many seconds late, as Android can do. */
export function delayAlarms(seconds: number) {
  alarmDelay = seconds * 1_000;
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
  return Array.from(shownNotifications.values(), ({ title, body, channel }) => ({
    title,
    body,
    channel,
  }));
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
  const { title, body, channelId, data } = scheduledAlerts.get(identifier)!;
  scheduledAlerts.delete(identifier);
  const behavior = isAppInForeground()
    ? await handleNotification({ request: { trigger: { channelId } } })
    : SHOW_AND_SOUND;
  if (behavior.shouldShowBanner || behavior.shouldShowList) {
    shownNotifications.set(identifier, {
      title,
      body,
      channel: findChannelName(channelId),
      data,
    });
  }
  if (behavior.shouldPlaySound) playedSoundCount++;
}
