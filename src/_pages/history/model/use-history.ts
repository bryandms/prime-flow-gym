import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { FinishedWorkout } from '@/entities/workout';

import { WORKOUTS_PER_PAGE, listFinishedWorkouts } from '../api/list-finished-workouts';

export function useHistory() {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const [workouts, setWorkouts] = useState<FinishedWorkout[]>();

  const loadedCount = useRef(0);
  useEffect(() => {
    loadedCount.current = workouts?.length ?? 0;
  }, [workouts]);

  const loadWorkouts = useCallback(async () => {
    // Reloads as many as there were, so the list keeps its place.
    const limit = Math.max(loadedCount.current, WORKOUTS_PER_PAGE);
    setWorkouts(await listFinishedWorkouts(database, { limit }));
  }, [database]);

  async function loadNextWorkouts() {
    const lastWorkout = workouts?.at(-1);
    if (!lastWorkout) return;

    const nextWorkouts = await listFinishedWorkouts(database, { previousWorkout: lastWorkout });
    if (nextWorkouts.length === 0) return;

    // The list may have changed while loading: only add to the one this page continues.
    setWorkouts((current) =>
      current?.at(-1)?.id === lastWorkout.id ? [...current, ...nextWorkouts] : current,
    );
  }

  useEffect(() => {
    if (isFocused) loadWorkouts();
  }, [isFocused, loadWorkouts]);

  return { workouts, loadNextWorkouts };
}
