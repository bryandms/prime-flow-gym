import type { Workout } from '../api/find-workout';

const SECOND = 1_000;

/** From the saved dates, so it stays right if the app closes. */
export function formatDuration({ startedAt }: Pick<Workout, 'startedAt'>, end: Date) {
  const totalSeconds = Math.floor((end.getTime() - Date.parse(startedAt)) / SECOND);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
