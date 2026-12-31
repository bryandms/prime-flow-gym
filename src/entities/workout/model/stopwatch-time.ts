import type { Stopwatch } from '../api/stopwatch';

/** As the screen shows them: zero only when it has ended. */
export function countSecondsLeft({ endsAt, millisecondsLeft }: Stopwatch) {
  const timeLeft = endsAt === null ? (millisecondsLeft ?? 0) : Date.parse(endsAt) - Date.now();
  return Math.max(0, Math.ceil(timeLeft / 1_000));
}
