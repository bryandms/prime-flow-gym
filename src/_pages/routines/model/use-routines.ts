import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { listRoutines, type Routine } from '../api/list-routines';

export function useRoutines() {
  const database = useSQLiteContext();
  const [routines, setRoutines] = useState<Routine[]>();
  const [hasLoadError, setHasLoadError] = useState(false);
  const [hasNextPageError, setHasNextPageError] = useState(false);

  const loadRoutines = useCallback(async () => {
    try {
      setRoutines(await listRoutines(database));
      setHasLoadError(false);
      setHasNextPageError(false);
    } catch {
      setRoutines(undefined);
      setHasLoadError(true);
    }
  }, [database]);

  async function loadNextRoutines() {
    const lastRoutine = routines?.at(-1);
    if (!lastRoutine) return;

    try {
      const nextRoutines = await listRoutines(database, lastRoutine);
      setHasNextPageError(false);
      if (nextRoutines.length === 0) return;

      // The list may have changed while loading: only add to the one this page continues.
      setRoutines((current) =>
        current?.at(-1)?.id === lastRoutine.id ? [...current, ...nextRoutines] : current,
      );
    } catch {
      setHasNextPageError(true);
    }
  }

  useFocusEffect(
    useCallback(() => {
      loadRoutines();
    }, [loadRoutines]),
  );

  return { routines, hasLoadError, hasNextPageError, loadRoutines, loadNextRoutines };
}
