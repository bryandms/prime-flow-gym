import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useCallback, useSyncExternalStore } from 'react';

type DownloadCount = { value: number; listeners: Set<() => void> };

const downloadCounts = new WeakMap<SQLiteDatabase, DownloadCount>();

/** Changes after each download that brought changes, so screens know when to load their data again. */
export function useDownloadCount() {
  const database = useSQLiteContext();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = getDownloadCount(database);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [database],
  );
  return useSyncExternalStore(subscribe, () => getDownloadCount(database).value);
}

export function recordDownload(database: SQLiteDatabase) {
  const downloadCount = getDownloadCount(database);
  downloadCount.value++;
  downloadCount.listeners.forEach((notify) => notify());
}

function getDownloadCount(database: SQLiteDatabase) {
  const downloadCount = downloadCounts.get(database) ?? { value: 0, listeners: new Set() };
  downloadCounts.set(database, downloadCount);
  return downloadCount;
}
