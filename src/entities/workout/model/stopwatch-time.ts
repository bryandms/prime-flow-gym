import type { Stopwatch } from '../api/stopwatch';

/** As the screen shows them: zero only when it has ended. */
export function countSecondsLeft({ endsAt, millisecondsLeft }: Stopwatch) {
  const timeLeft = endsAt === null ? (millisecondsLeft ?? 0) : Date.parse(endsAt) - Date.now();
  return Math.max(0, Math.ceil(timeLeft / 1_000));
}

/** At least one second, because a set without time is not done. */
export function countSecondsDone(stopwatch: Stopwatch) {
  return Math.max(1, stopwatch.target - countSecondsLeft(stopwatch));
}
