import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useEffectEvent, useState } from 'react';

import { countSecondsLeft, type SavedWorkout, type Stopwatch } from '@/entities/workout';
import { useClockValue } from '@/shared/date';

import { finishEndedStopwatch, finishStopwatch } from '../api/finish-stopwatch';
import { pauseStopwatch } from '../api/pause-stopwatch';
import { resumeStopwatch } from '../api/resume-stopwatch';
import { startStopwatch } from '../api/start-stopwatch';

type StopwatchOptions = {
  workoutId: string;
  /** Undefined until the workout is loaded. */
  workout: SavedWorkout | undefined;
  /** Loads the workout, which has the stopwatch. */
  onChanged: () => Promise<unknown>;
};

export type TimedSet = Pick<Stopwatch, 'setId' | 'target' | 'weight'>;

/** What failed: changing the stopwatch, or saving its set. */
type FailedAction = 'change' | 'save';

/** The message goes away when the stopwatch changes, also from another screen. */
type Failure = { action: FailedAction; endsAt: string | null };

export type StopwatchControls = ReturnType<typeof useStopwatch>;

/** Saves the set by itself when the time is over. If that fails, it tries again on returning. */
export function useStopwatch({ workoutId, workout, onChanged }: StopwatchOptions) {
  const database = useSQLiteContext();
  const [lastFailure, setLastFailure] = useState<Failure>();
  // The screens behind the open one keep an older version of the workout.
  const isFocused = useIsFocused();
  const stopwatch = workout?.stopwatch ?? null;
  const endsAt = stopwatch?.endsAt ?? null;
  const hasEnded = useClockValue(() => stopwatch !== null && countSecondsLeft(stopwatch) === 0);

  const finishEnded = useEffectEvent(() =>
    run('save', () => finishEndedStopwatch(database, workoutId)),
  );

  useEffect(() => {
    if (hasEnded && isFocused) finishEnded();
  }, [hasEnded, isFocused]);

  /** Returns whether it was saved. */
  async function run(action: FailedAction, saveChange: () => Promise<void>) {
    setLastFailure(undefined);
    const isSaved = await saveChange().then(
      () => true,
      () => false,
    );
    if (!isSaved) setLastFailure({ action, endsAt });
    await onChanged();
    return isSaved;
  }

  return {
    failure: lastFailure?.endsAt === endsAt ? lastFailure.action : undefined,
    start: (timedSet: TimedSet) =>
      run('change', () => startStopwatch(database, { workoutId, ...timedSet })),
    pause: () => run('change', () => pauseStopwatch(database, workoutId)),
    resume: () => run('change', () => resumeStopwatch(database, workoutId)),
    finish: () => run('save', () => finishStopwatch(database, workoutId)),
  };
}
