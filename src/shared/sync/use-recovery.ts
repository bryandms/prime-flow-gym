import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import { recoverData } from './download-changes';

/** The progress of the first download, for a screen that lists data it brings. */
export function useRecovery() {
  const database = useSQLiteContext();
  const [isRecovering, setIsRecovering] = useState(false);
  const [hasRecoveryError, setHasRecoveryError] = useState(false);

  /** The screen calls it together with showing what it loaded, so both change at once. */
  const showRecovery = useCallback((isRecovered: boolean) => {
    setIsRecovering(!isRecovered);
    setHasRecoveryError(false);
  }, []);

  /** Loads the screen and, if the first download is missing, does it and loads again. */
  const loadAndRecover = useCallback(
    async (load: () => Promise<boolean>) => {
      const isRecovered = await load();
      if (isRecovered) return;

      try {
        await recoverData(database);
        await load();
      } catch {
        setIsRecovering(false);
        setHasRecoveryError(true);
      }
    },
    [database],
  );

  return { isRecovering, hasRecoveryError, showRecovery, loadAndRecover };
}
