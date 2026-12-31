import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import type { SavedWorkout, Stopwatch } from '@/entities/workout';

import { finishEndedStopwatch, finishStopwatch } from '../api/finish-stopwatch';
import { pauseStopwatch } from '../api/pause-stopwatch';
import { resumeStopwatch } from '../api/resume-stopwatch';
import { startStopwatch } from '../api/start-stopwatch';
import { useStopwatchEnd } from './use-stopwatch-end';

type StopwatchOptions = {
  workoutId: string;
  /** Undefined until the workout is loaded. */
  workout: SavedWorkout | undefined;
  /** Loads the workout, which has the stopwatch. */
  onChanged: () => Promise<unknown>;
};

export type TimedSet = Pick<Stopwatch, 'setId' | 'target' | 'weight'>;

/** Why it failed: another one is running, it could not change, or its set was not saved. */
type FailureReason = 'busy' | 'change' | 'save';

/** The message goes away when the stopwatch changes, also from another screen. */
type Failure = { reason: FailureReason; endsAt: string | null };

export type StopwatchControls = ReturnType<typeof useStopwatch>;

/** Saves the set by itself when the time is over. If that fails, it tries again on returning. */
export function useStopwatch({ workoutId, workout, onChanged }: StopwatchOptions) {
  const database = useSQLiteContext();
  const [lastFailure, setLastFailure] = useState<Failure>();
  const stopwatch = workout?.stopwatch ?? null;
  const endsAt = stopwatch?.endsAt ?? null;

  useStopwatchEnd(stopwatch, () => run('save', () => finishEndedStopwatch(database, workoutId)));

  /** Returns whether it was saved. */
  async function run(reason: FailureReason, saveChange: () => Promise<void>) {
    setLastFailure(undefined);
    const isSaved = await saveChange().then(
      () => true,
      () => false,
    );
    if (!isSaved) setLastFailure({ reason, endsAt });
    await onChanged();
    return isSaved;
  }

  async function start(timedSet: TimedSet) {
    if (stopwatch) {
      setLastFailure({ reason: 'busy', endsAt });
      return false;
    }
    return run('change', () => startStopwatch(database, { workoutId, ...timedSet }));
  }

  return {
    failure: lastFailure?.endsAt === endsAt ? lastFailure.reason : undefined,
    start,
    pause: () => run('change', () => pauseStopwatch(database, workoutId)),
    resume: () => run('change', () => resumeStopwatch(database, workoutId)),
    finish: () => run('save', () => finishStopwatch(database, workoutId)),
  };
}
