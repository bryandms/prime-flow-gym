import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { getBackup } from './backup';
import { hasPendingChanges } from './has-pending-changes';

/** Reads them again after each backup, and after the data is deleted. */
export function useHasPendingChanges() {
  const database = useSQLiteContext();
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    const { listeners } = getBackup(database);
    function load() {
      hasPendingChanges(database).then(setHasChanges, () => {});
    }
    load();
    listeners.add(load);
    return () => {
      listeners.delete(load);
    };
  }, [database]);

  return hasChanges;
}
