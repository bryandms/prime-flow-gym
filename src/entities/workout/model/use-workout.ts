import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { useDownloadCount } from '@/shared/sync';

import { findWorkout, type SavedWorkout } from '../api/find-workout';

export function useWorkout(id: string) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const downloadCount = useDownloadCount();
  const [workout, setWorkout] = useState<SavedWorkout>();
  const [hasLoadError, setHasLoadError] = useState(false);

  /** Returns the workout as it is now, or nothing if it cannot be read. */
  const loadWorkout = useCallback(
    () =>
      findWorkout(database, id).then(
        (savedWorkout) => {
          setWorkout(savedWorkout);
          setHasLoadError(false);
          return savedWorkout;
        },
        () => {
          setWorkout(undefined);
          setHasLoadError(true);
          return undefined;
        },
      ),
    [database, id],
  );

  useEffect(() => {
    if (isFocused) loadWorkout();
  }, [isFocused, downloadCount, loadWorkout]);

  return { workout, hasLoadError, loadWorkout };
}
