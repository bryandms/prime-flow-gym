import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { FinishedWorkout } from '@/entities/workout';
import { useDownloadCount } from '@/shared/sync';

import { WORKOUTS_PER_PAGE, listFinishedWorkouts } from '../api/list-finished-workouts';

export function useHistory() {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const downloadCount = useDownloadCount();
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
      setWorkouts(await listFinishedWorkouts(database, { limit }));
      setHasLoadError(false);
      setHasNextPageError(false);
    } catch {
      setWorkouts(undefined);
      setHasLoadError(true);
    }
  }, [database]);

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
    if (isFocused) loadWorkouts();
  }, [isFocused, downloadCount, loadWorkouts]);

  return { workouts, hasLoadError, hasNextPageError, loadWorkouts, loadNextWorkouts };
}
