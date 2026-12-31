import type { FinishedWorkout, Workout } from '../api/find-workout';

/** From the saved date, so it stays right if the app closes. */
export function formatDuration(workout: Workout, end: Date) {
  const { hours, minutes, seconds } = splitDuration(workout, end);
  const paddedSeconds = padNumber(seconds);
  return hours === 0
    ? `${minutes}:${paddedSeconds}`
    : `${hours}:${padNumber(minutes)}:${paddedSeconds}`;
}

/** For example, "1 h 5 min". */
export function describeMinutes(workout: FinishedWorkout) {
  const { hours, minutes } = splitDuration(workout, new Date(workout.finishedAt));
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes} min`;
}

/** For example, "1 h 5 min 9 s". */
export function describeSeconds(workout: FinishedWorkout) {
  const { seconds } = splitDuration(workout, new Date(workout.finishedAt));
  return `${describeMinutes(workout)} ${seconds} s`;
}

/** Zero if the clock was moved back. */
function splitDuration({ startedAt }: Workout, end: Date) {
  const totalSeconds = Math.max(0, Math.floor((end.getTime() - Date.parse(startedAt)) / 1_000));
  return {
    hours: Math.floor(totalSeconds / 3_600),
    minutes: Math.floor(totalSeconds / 60) % 60,
    seconds: totalSeconds % 60,
  };
}

function padNumber(value: number) {
  return String(value).padStart(2, '0');
}
