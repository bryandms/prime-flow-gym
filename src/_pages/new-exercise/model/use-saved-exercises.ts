import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { listSavedExercises, type SavedExercise } from '../api/list-saved-exercises';

export function useSavedExercises() {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const [exercises, setExercises] = useState<SavedExercise[]>();

  useEffect(() => {
    if (isFocused) listSavedExercises(database).then(setExercises);
  }, [database, isFocused]);

  return { exercises };
}
