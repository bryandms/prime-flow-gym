import type { Workout } from '../api/find-workout';

/** From the saved date, so it stays right if the app closes. Zero if the clock was moved back. */
export function formatDuration({ startedAt }: Workout, end: Date) {
  const totalSeconds = Math.max(0, Math.floor((end.getTime() - Date.parse(startedAt)) / 1_000));
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const seconds = padNumber(totalSeconds % 60);
  return hours === 0 ? `${minutes}:${seconds}` : `${hours}:${padNumber(minutes)}:${seconds}`;
}

function padNumber(value: number) {
  return String(value).padStart(2, '0');
}
