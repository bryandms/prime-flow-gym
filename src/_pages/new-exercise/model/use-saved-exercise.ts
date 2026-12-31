import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { findSavedExercise } from '../api/find-saved-exercise';

type SavedExercise = Awaited<ReturnType<typeof findSavedExercise>>;

export function useSavedExercise(exerciseId: string) {
  const database = useSQLiteContext();
  const [exercise, setExercise] = useState<SavedExercise>();
  const [hasLoadError, setHasLoadError] = useState(false);

  const loadExercise = useCallback(
    () => findSavedExercise(database, exerciseId).then(setExercise, () => setHasLoadError(true)),
    [database, exerciseId],
  );

  useEffect(() => {
    loadExercise();
  }, [loadExercise]);

  return { exercise, hasLoadError, loadExercise };
}
