import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { isDataRecovered, useDownloadCount, useRecovery } from '@/shared/sync';

import { listSavedExercises, type SavedExercise } from '../api/list-saved-exercises';

export function useSavedExercises(routineId: string) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const downloadCount = useDownloadCount();
  const { isRecovering, hasRecoveryError, showRecovery, loadAndRecover } = useRecovery();
  const [exercises, setExercises] = useState<SavedExercise[]>();
  const [hasLoadError, setHasLoadError] = useState(false);

  const loadExercises = useCallback(async () => {
    try {
      const savedExercises = await listSavedExercises(database, routineId);
      const isRecovered = await isDataRecovered(database);
      setExercises(savedExercises);
      showRecovery(isRecovered);
      setHasLoadError(false);
      return isRecovered;
    } catch {
      setHasLoadError(true);
      return false;
    }
  }, [database, routineId, showRecovery]);

  useEffect(() => {
    if (isFocused) loadAndRecover(loadExercises);
  }, [isFocused, downloadCount, loadExercises, loadAndRecover]);

  return {
    exercises,
    isRecovering,
    hasRecoveryError,
    hasLoadError,
    retryLoading: () => loadAndRecover(loadExercises),
  };
}
