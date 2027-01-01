import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';

import { useDownloadCount } from '@/shared/sync';

import { findTechnique, type SavedTechnique } from '../api/find-technique';

export function useSavedTechnique(routineExerciseId: string) {
  const database = useSQLiteContext();
  const downloadCount = useDownloadCount();
  const [technique, setTechnique] = useState<SavedTechnique>();
  const [hasLoadError, setHasLoadError] = useState(false);

  const loadTechnique = useCallback(
    () =>
      findTechnique(database, routineExerciseId).then(
        (savedTechnique) => {
          setTechnique(savedTechnique);
          setHasLoadError(false);
        },
        () => setHasLoadError(true),
      ),
    [database, routineExerciseId],
  );

  useEffect(() => {
    loadTechnique();
  }, [downloadCount, loadTechnique]);

  return { technique, hasLoadError, loadTechnique };
}
