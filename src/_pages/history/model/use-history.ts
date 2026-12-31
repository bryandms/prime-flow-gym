import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { FinishedWorkout } from '@/entities/workout';
import { isDataRecovered, useDownloadCount, useRecovery } from '@/shared/sync';

import { WORKOUTS_PER_PAGE, listFinishedWorkouts } from '../api/list-finished-workouts';

export function useHistory() {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const downloadCount = useDownloadCount();
  const { isRecovering, hasRecoveryError, showRecovery, loadAndRecover } = useRecovery();
  const [workouts, setWorkouts] = useState<FinishedWorkout[]>();
  const [hasLoadError, setHasLoadError] = useState(false);
  const [hasNextPageError, setHasNextPageError] = useState(false);

  const loadedCount = useRef(0);
  useEffect(() => {
    loadedCount.current = workouts?.length ?? 0;
  }, [workouts]);

  const loadWorkouts = useCallback(async () => {
    try {
      // Reloads as many as there were, so the list keeps its place.
      const limit = Math.max(loadedCount.current, WORKOUTS_PER_PAGE);
      const savedWorkouts = await listFinishedWorkouts(database, { limit });
      const isRecovered = await isDataRecovered(database);
      setWorkouts(savedWorkouts);
      showRecovery(isRecovered);
      setHasLoadError(false);
      setHasNextPageError(false);
      return isRecovered;
    } catch {
      setWorkouts(undefined);
      setHasLoadError(true);
      return false;
    }
  }, [database, showRecovery]);

  async function loadNextWorkouts() {
    const lastWorkout = workouts?.at(-1);
    if (!lastWorkout) return;

    try {
      const nextWorkouts = await listFinishedWorkouts(database, { previousWorkout: lastWorkout });
      setHasNextPageError(false);
      if (nextWorkouts.length === 0) return;

      // The list may have changed while loading: only add to the one this page continues.
      setWorkouts((current) =>
        current?.at(-1)?.id === lastWorkout.id ? [...current, ...nextWorkouts] : current,
      );
    } catch {
      setHasNextPageError(true);
    }
  }

  useEffect(() => {
    if (isFocused) loadAndRecover(loadWorkouts);
  }, [isFocused, downloadCount, loadWorkouts, loadAndRecover]);

  return {
    workouts,
    isRecovering,
    hasRecoveryError,
    hasLoadError,
    // Only one error fits under the list, and retrying the recovery reloads the pages too.
    hasNextPageError: hasNextPageError && !hasRecoveryError,
    retryLoading: () => loadAndRecover(loadWorkouts),
    loadNextWorkouts,
  };
}
