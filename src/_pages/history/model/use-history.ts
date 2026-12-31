import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import type { FinishedWorkout } from '@/entities/workout';

import { listFinishedWorkouts } from '../api/list-finished-workouts';

export function useHistory() {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const [workouts, setWorkouts] = useState<FinishedWorkout[]>();

  const loadWorkouts = useCallback(
    () => listFinishedWorkouts(database).then(setWorkouts),
    [database],
  );

  useEffect(() => {
    if (isFocused) loadWorkouts();
  }, [isFocused, loadWorkouts]);

  return { workouts };
}
