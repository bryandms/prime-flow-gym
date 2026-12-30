import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { findWorkout, type Workout } from '../api/find-workout';

export function useWorkout(id: string) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const [workout, setWorkout] = useState<Workout>();

  const loadWorkout = useCallback(() => findWorkout(database, id).then(setWorkout), [database, id]);

  useEffect(() => {
    if (isFocused) loadWorkout();
  }, [isFocused, loadWorkout]);

  return { workout, loadWorkout };
}
