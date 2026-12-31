import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import type { WorkoutExercise } from '@/entities/workout';
import { useDownloadCount } from '@/shared/sync';

import { listLastResults, type LastResult } from '../api/list-last-results';

/** They are only a guide, so a failure shows nothing instead of getting in the way. */
export function useLastResults({ id, sets }: WorkoutExercise) {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const downloadCount = useDownloadCount();
  const setCount = sets.length;
  const [lastResults, setLastResults] = useState<LastResult[]>([]);

  useEffect(() => {
    if (!isFocused) return;
    listLastResults(database, id).then(setLastResults, () => setLastResults([]));
  }, [database, isFocused, downloadCount, id, setCount]);

  return lastResults;
}
