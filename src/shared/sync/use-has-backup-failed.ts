import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useSyncExternalStore } from 'react';

import { getBackup } from './backup';

/** Stays true until a backup succeeds, even while another one is running. */
export function useHasBackupFailed() {
  const database = useSQLiteContext();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = getBackup(database);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [database],
  );
  return useSyncExternalStore(subscribe, () => getBackup(database).hasFailed);
}
