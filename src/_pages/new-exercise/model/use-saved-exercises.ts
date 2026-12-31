import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { listSavedExercises, type SavedExercise } from '../api/list-saved-exercises';

export function useSavedExercises(routineId: string) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const [exercises, setExercises] = useState<SavedExercise[]>();
  const [hasLoadError, setHasLoadError] = useState(false);

  const loadExercises = useCallback(
    () =>
      listSavedExercises(database, routineId).then(
        (savedExercises) => {
          setExercises(savedExercises);
          setHasLoadError(false);
        },
        () => setHasLoadError(true),
      ),
    [database, routineId],
  );

  useEffect(() => {
    if (isFocused) loadExercises();
  }, [isFocused, loadExercises]);

  return { exercises, hasLoadError, loadExercises };
}
