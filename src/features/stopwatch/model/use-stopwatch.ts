import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useEffectEvent } from 'react';

import { countSecondsLeft, type SavedWorkout, type Stopwatch } from '@/entities/workout';
import { useClockValue } from '@/shared/date';

import { finishEndedStopwatch } from '../api/finish-stopwatch';
import { startStopwatch } from '../api/start-stopwatch';

type StopwatchOptions = {
  workoutId: string;
  /** Undefined until the workout is loaded. */
  workout: SavedWorkout | undefined;
  /** Loads the workout, which has the stopwatch. */
  onChanged: () => Promise<unknown>;
};

export type TimedSet = Pick<Stopwatch, 'setId' | 'target' | 'weight'>;

/** Saves the set by itself when the time is over. */
export function useStopwatch({ workoutId, workout, onChanged }: StopwatchOptions) {
  const database = useSQLiteContext();
  // The screens behind the open one keep an older version of the workout.
  const isFocused = useIsFocused();
  const stopwatch = workout?.stopwatch ?? null;
  const hasEnded = useClockValue(() => stopwatch !== null && countSecondsLeft(stopwatch) === 0);

  const finishEnded = useEffectEvent(async () => {
    await finishEndedStopwatch(database, workoutId);
    await onChanged();
  });

  useEffect(() => {
    if (hasEnded && isFocused) finishEnded();
  }, [hasEnded, isFocused]);

  async function start(timedSet: TimedSet) {
    await startStopwatch(database, { workoutId, ...timedSet });
    await onChanged();
  }

  return { start };
}
