import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { useDownloadCount } from '@/shared/sync';

import { findExercise, type SavedExercise } from '../api/find-exercise';

export function useSavedExercise(routineExerciseId: string) {
  const database = useSQLiteContext();
  const downloadCount = useDownloadCount();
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
  }, [downloadCount, loadExercise]);

  return { exercise, hasLoadError, loadExercise };
}
