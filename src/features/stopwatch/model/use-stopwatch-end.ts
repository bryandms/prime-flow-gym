import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';

import { countSecondsLeft, type Stopwatch } from '@/entities/workout';
import { useClockValue } from '@/shared/date';

import { useIsAppActive } from './use-is-app-active';

/** Runs the action when the time is over, or on returning to a screen where it already was. */
export function useStopwatchEnd(stopwatch: Stopwatch | null, onEnd: () => void) {
  // The screens behind the open one keep an older version of the workout.
  const isFocused = useIsFocused();
  // Saving the set removes its notification, which the user has not seen in the background.
  const isActive = useIsAppActive();
  const hasEnded = useClockValue(() => stopwatch !== null && countSecondsLeft(stopwatch) === 0);
  const runAction = useEffectEvent(onEnd);

  useEffect(() => {
    if (hasEnded && isFocused && isActive) runAction();
  }, [hasEnded, isFocused, isActive]);
}
