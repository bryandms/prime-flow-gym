import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { useDownloadCount } from '@/shared/sync';

import { listLastResults, type LastResult } from '../api/list-last-results';

/** They are only a guide, so a failure shows nothing instead of getting in the way. */
export function useLastResults(workoutExerciseId: string) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const downloadCount = useDownloadCount();
  const [lastResults, setLastResults] = useState<LastResult[]>([]);

  useEffect(() => {
    if (!isFocused) return;
    listLastResults(database, workoutExerciseId).then(setLastResults, () => setLastResults([]));
  }, [database, isFocused, downloadCount, workoutExerciseId]);

  return lastResults;
}
