import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { listSavedExercises, type SavedExercise } from '../api/list-saved-exercises';

export function useSavedExercises(routineId: string) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const [exercises, setExercises] = useState<SavedExercise[]>();

  useEffect(() => {
    if (isFocused) listSavedExercises(database, routineId).then(setExercises);
  }, [database, isFocused, routineId]);

  return { exercises };
}
