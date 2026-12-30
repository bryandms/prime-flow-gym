import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { isDataRecovered, recoverData, useDownloadCount } from '@/shared/sync';

import { countUnavailableRoutines } from '../api/count-unavailable-routines';
import { findWorkoutInProgress, type WorkoutInProgress } from '../api/find-workout-in-progress';
import { ROUTINES_PER_PAGE, listRoutines, type Routine } from '../api/list-routines';

export type LoadedRoutines = ReturnType<typeof useRoutines>;

export function useRoutines({ isAvailable }: { isAvailable: boolean }) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const downloadCount = useDownloadCount();
  const [routines, setRoutines] = useState<Routine[]>();
  const [workoutInProgress, setWorkoutInProgress] = useState<WorkoutInProgress | null>(null);
  const [unavailableCount, setUnavailableCount] = useState(0);
  const [isRecovering, setIsRecovering] = useState(false);
  const [hasRecoveryError, setHasRecoveryError] = useState(false);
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
      const savedWorkout = await findWorkoutInProgress(database);
      const isRecovered = await isDataRecovered(database);
      setRoutines(savedRoutines);
      setWorkoutInProgress(savedWorkout);
      setUnavailableCount(savedUnavailableCount);
      setIsRecovering(!isRecovered);
      setHasRecoveryError(false);
      setHasLoadError(false);
      setHasNextPageError(false);
      return isRecovered;
    } catch {
      setRoutines(undefined);
      setHasLoadError(true);
      return false;
    }
  }, [database, isAvailable]);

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

  const recoverMissingRoutines = useCallback(
    async (isRecovered: boolean) => {
      if (isRecovered) return;

      try {
        await recoverData(database);
        await loadRoutines();
      } catch {
        setIsRecovering(false);
        setHasRecoveryError(true);
      }
    },
    [database, loadRoutines],
  );

  useEffect(() => {
    if (isFocused) loadRoutines().then(recoverMissingRoutines);
  }, [isFocused, downloadCount, loadRoutines, recoverMissingRoutines]);

  async function retryLoading() {
    await recoverMissingRoutines(await loadRoutines());
  }

  return {
    routines,
    workoutInProgress,
    unavailableCount,
    isRecovering,
    hasRecoveryError,
    hasLoadError,
    // Only one error fits under the list, and retrying the recovery reloads the pages too.
    hasNextPageError: hasNextPageError && !hasRecoveryError,
    retryLoading,
    loadNextRoutines,
  };
}
