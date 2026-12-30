import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { findExercise, type SavedExercise } from '../api/find-exercise';

export function useSavedExercise(routineExerciseId: string) {
  const database = useSQLiteContext();
  const [exercise, setExercise] = useState<SavedExercise>();
  const [hasLoadError, setHasLoadError] = useState(false);

  const loadExercise = useCallback(
    () =>
      findExercise(database, routineExerciseId).then(
        (savedExercise) => {
          setExercise(savedExercise);
          setHasLoadError(false);
        },
        () => setHasLoadError(true),
      ),
    [database, routineExerciseId],
  );

  useEffect(() => {
    loadExercise();
  }, [loadExercise]);

  return { exercise, hasLoadError, loadExercise };
}
