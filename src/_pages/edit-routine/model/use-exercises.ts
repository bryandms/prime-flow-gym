import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { useDownloadCount } from '@/shared/sync';

import { listExercises, type RoutineExercise } from '../api/list-exercises';

export function useExercises(routineId: string) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const downloadCount = useDownloadCount();
  const [exercises, setExercises] = useState<RoutineExercise[]>([]);
  const [hasLoadError, setHasLoadError] = useState(false);

  const loadExercises = useCallback(
    () =>
      listExercises(database, routineId).then(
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
  }, [isFocused, downloadCount, loadExercises]);

  return { exercises, hasLoadError, loadExercises };
}
