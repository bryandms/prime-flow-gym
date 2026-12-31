import { randomUUID } from 'expo-crypto';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useDownloadCount } from '@/shared/sync';

import { findSavedExercise } from '../api/find-saved-exercise';

type SavedExercise = Awaited<ReturnType<typeof findSavedExercise>>;

/** The chosen exercise, and the place it will take in the routine. */
export function useSavedExercise(routineId: string, exerciseId: string) {
  const database = useSQLiteContext();
  const downloadCount = useDownloadCount();
  const [routineExerciseId] = useState(randomUUID);
  const [exercise, setExercise] = useState<SavedExercise>();
  const [hasLoadError, setHasLoadError] = useState(false);

  const place = useMemo(
    () => ({ routineExerciseId, routineId, exerciseId }),
    [routineExerciseId, routineId, exerciseId],
  );

  const loadExercise = useCallback(
    () => findSavedExercise(database, place).then(setExercise, () => setHasLoadError(true)),
    [database, place],
  );

  useEffect(() => {
    loadExercise();
  }, [downloadCount, loadExercise]);

  return { exercise, place, hasLoadError, loadExercise };
}
