import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { findWorkout, type Workout } from '../api/find-workout';

export function useWorkout(id: string) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const [workout, setWorkout] = useState<Workout>();

  useEffect(() => {
    if (isFocused) findWorkout(database, id).then(setWorkout);
  }, [database, id, isFocused]);

  return { workout };
}
