import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { useDownloadCount } from '@/shared/sync';

import { findRoutine, type SavedRoutine } from '../api/find-routine';

export function useSavedRoutine(id: string) {
  const database = useSQLiteContext();
  const downloadCount = useDownloadCount();
  const [routine, setRoutine] = useState<SavedRoutine>();
  const [hasLoadError, setHasLoadError] = useState(false);

  const loadRoutine = useCallback(
    () =>
      findRoutine(database, id).then(
        (savedRoutine) => {
          setRoutine(savedRoutine);
          setHasLoadError(false);
        },
        () => setHasLoadError(true),
      ),
    [database, id],
  );

  useEffect(() => {
    loadRoutine();
  }, [downloadCount, loadRoutine]);

  return { routine, hasLoadError, loadRoutine };
}
