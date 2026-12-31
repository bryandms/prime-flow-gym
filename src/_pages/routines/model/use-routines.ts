import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { SavedWorkout } from '@/entities/workout';
import { finishEndedStopwatch, useStopwatchEnd } from '@/features/stopwatch';
import { isDataRecovered, useDownloadCount, useRecovery } from '@/shared/sync';

import { countUnavailableRoutines } from '../api/count-unavailable-routines';
import { findCurrentWorkout } from '../api/find-current-workout';
import { ROUTINES_PER_PAGE, listRoutines, type Routine } from '../api/list-routines';

export type LoadedRoutines = ReturnType<typeof useRoutines>;

export function useRoutines({ isAvailable }: { isAvailable: boolean }) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const downloadCount = useDownloadCount();
  const { isRecovering, hasRecoveryError, showRecovery, loadAndRecover } = useRecovery();
  const [routines, setRoutines] = useState<Routine[]>();
  const [workoutInProgress, setWorkoutInProgress] = useState<SavedWorkout | null>(null);
  const [unavailableCount, setUnavailableCount] = useState(0);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [hasNextPageError, setHasNextPageError] = useState(false);

  const loadedCount = useRef(0);
  useEffect(() => {
    loadedCount.current = routines?.length ?? 0;
  }, [routines]);

  const loadRoutines = useCallback(async () => {
    try {
      // Reloads as many as there were, so the list keeps its place.
      const limit = Math.max(loadedCount.current, ROUTINES_PER_PAGE);
      const savedRoutines = await listRoutines(database, { isAvailable, limit });
      const savedUnavailableCount = await countUnavailableRoutines(database);
      const savedWorkout = await findCurrentWorkout(database);
      const isRecovered = await isDataRecovered(database);
      setRoutines(savedRoutines);
      setWorkoutInProgress(savedWorkout);
      setUnavailableCount(savedUnavailableCount);
      showRecovery(isRecovered);
      setHasLoadError(false);
      setHasNextPageError(false);
      return isRecovered;
    } catch {
      setRoutines(undefined);
      setHasLoadError(true);
      return false;
    }
  }, [database, isAvailable, showRecovery]);

  useStopwatchEnd(workoutInProgress?.stopwatch ?? null, saveEndedSet);

  async function saveEndedSet() {
    if (!workoutInProgress) return;

    // If it fails, the screens of the workout try again and say it.
    await finishEndedStopwatch(database, workoutInProgress.id).catch(() => {});
    await loadRoutines();
  }

  async function loadNextRoutines() {
    const lastRoutine = routines?.at(-1);
    if (!lastRoutine) return;

    try {
      const nextRoutines = await listRoutines(database, {
        isAvailable,
        previousRoutine: lastRoutine,
      });
      setHasNextPageError(false);
      if (nextRoutines.length === 0) return;

      // The list may have changed while loading: only add to the one this page continues.
      setRoutines((current) =>
        current?.at(-1)?.id === lastRoutine.id ? [...current, ...nextRoutines] : current,
      );
    } catch {
      setHasNextPageError(true);
    }
  }

  useEffect(() => {
    if (isFocused) loadAndRecover(loadRoutines);
  }, [isFocused, downloadCount, loadRoutines, loadAndRecover]);

  return {
    routines,
    workoutInProgress,
    unavailableCount,
    isRecovering,
    hasRecoveryError,
    hasLoadError,
    // Only one error fits under the list, and retrying the recovery reloads the pages too.
    hasNextPageError: hasNextPageError && !hasRecoveryError,
    loadRoutines,
    retryLoading: () => loadAndRecover(loadRoutines),
    loadNextRoutines,
  };
}
