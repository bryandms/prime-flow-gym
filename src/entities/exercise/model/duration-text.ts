import { formatTime } from '@/shared/date';

const TIME_PARTS = /^(?:(\d+):)?(\d+):(\d{2})$/;

/** The text of a field for a duration in seconds, which is empty without one. */
export function formatDuration(seconds: number | null) {
  return seconds === null ? '' : formatTime(seconds);
}

/** Puts the colons while the user writes only digits: "130" is "1:30", and "45" is "0:45". */
export function writeDuration(text: string) {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '');
  if (digits === '') return '';

  const [, hours, minutes, seconds] = /^(\d*?)(\d{1,2}?)(\d{2})$/.exec(digits.padStart(3, '0'))!;
  return [hours, minutes, seconds].filter((part) => part !== '').join(':');
}

/** The seconds of a text with that format, or zero without one. "0:90" is also 90. */
export function parseDuration(text: string) {
  const [, hours = 0, minutes = 0, seconds = 0] = TIME_PARTS.exec(text) ?? [];
  return Number(hours) * 3_600 + Number(minutes) * 60 + Number(seconds);
}

/** The same time with its seconds and minutes below 60: "0:90" becomes "1:30". */
export function tidyDuration(text: string) {
  return text === '' ? '' : formatDuration(parseDuration(text));
}
