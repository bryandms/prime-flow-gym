import { formatTime, splitTime } from '@/shared/date';

import type { FinishedWorkout, Workout } from '../api/find-workout';

/** From the saved date, so it stays right if the app closes. */
export function formatDuration(workout: Workout, end: Date) {
  return formatTime(countSeconds(workout, end));
}

/** For example, "1 h 5 min". */
export function describeMinutes(workout: FinishedWorkout) {
  const { hours, minutes } = splitTime(countSeconds(workout, new Date(workout.finishedAt)));
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes} min`;
}

/** For example, "1 h 5 min 9 s". */
export function describeSeconds(workout: FinishedWorkout) {
  const { seconds } = splitTime(countSeconds(workout, new Date(workout.finishedAt)));
  return `${describeMinutes(workout)} ${seconds} s`;
}

/** Zero if the clock was moved back. */
function countSeconds({ startedAt }: Workout, end: Date) {
  return Math.max(0, Math.floor((end.getTime() - Date.parse(startedAt)) / 1_000));
}
