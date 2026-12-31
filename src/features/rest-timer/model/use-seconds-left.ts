import { useCallback, useSyncExternalStore } from 'react';

const REFRESH_TIME = 250;

/** From the date, so it stays right in the background. The timer only looks at the clock again. */
export function useSecondsLeft(endsAt: string) {
  const countSecondsLeft = useCallback(
    () => Math.max(0, Math.ceil((Date.parse(endsAt) - Date.now()) / 1_000)),
    [endsAt],
  );
  return useSyncExternalStore(subscribeToClock, countSecondsLeft);
}

function subscribeToClock(refresh: () => void) {
  const timer = setInterval(refresh, REFRESH_TIME);
  return () => clearInterval(timer);
}
