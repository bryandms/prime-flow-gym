import { useIsFocused } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ROUTINES_PER_PAGE, listRoutines, type Routine } from '../api/list-routines';

export function useRoutines() {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const [routines, setRoutines] = useState<Routine[]>();
  const [hasLoadError, setHasLoadError] = useState(false);
  const [hasNextPageError, setHasNextPageError] = useState(false);

  const loadedCount = useRef(0);
  useEffect(() => {
    loadedCount.current = routines?.length ?? 0;
  }, [routines]);

  const loadRoutines = useCallback(async () => {
    try {
      // Reloads as many as there were, so the list keeps its place.
      const limit = Math.max(loadedCount.current, ROUTINES_PER_PAGE);
      setRoutines(await listRoutines(database, { limit }));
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
      const nextRoutines = await listRoutines(database, { previousRoutine: lastRoutine });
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

  useEffect(() => {
    if (isFocused) loadRoutines();
  }, [isFocused, loadRoutines]);

  return { routines, hasLoadError, hasNextPageError, loadRoutines, loadNextRoutines };
}
