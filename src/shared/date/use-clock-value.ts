import { useSyncExternalStore } from 'react';

const REFRESH_TIME = 250;

/**
 * A value that depends on the current time. It is always read from the clock, so it stays right in
 * the background. The timer only reads it again.
 */
export function useClockValue<Value extends string | number | boolean>(readValue: () => Value) {
  return useSyncExternalStore(subscribeToClock, readValue);
}

function subscribeToClock(refresh: () => void) {
  const timer = setInterval(refresh, REFRESH_TIME);
  return () => clearInterval(timer);
}
