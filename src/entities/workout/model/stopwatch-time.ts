import type { ShownStopwatch, Stopwatch } from '../api/stopwatch';

/** As the screen shows them: zero only when it has ended. */
export function countSecondsLeft({ endsAt, millisecondsLeft }: Stopwatch) {
  const timeLeft = endsAt === null ? (millisecondsLeft ?? 0) : Date.parse(endsAt) - Date.now();
  return Math.max(0, Math.ceil(timeLeft / 1_000));
}

/**
 * What the user sees: up from zero in a set to failure, and down to zero in the others. If the clock
 * of the phone goes back, more time can be left than the target.
 */
export function countSecondsShown(stopwatch: ShownStopwatch) {
  const secondsLeft = countSecondsLeft(stopwatch);
  return stopwatch.isToFailure ? Math.max(0, stopwatch.target - secondsLeft) : secondsLeft;
}

/** At least one second, because a set without time is not done. */
export function countSecondsDone(stopwatch: Stopwatch) {
  return Math.max(1, stopwatch.target - countSecondsLeft(stopwatch));
}
