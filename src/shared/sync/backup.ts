import type { SQLiteDatabase } from 'expo-sqlite';

export type Backup = {
  running?: Promise<void>;
  isRequested: boolean;
  hasFailed: boolean;
  listeners: Set<() => void>;
};

const backups = new WeakMap<SQLiteDatabase, Backup>();

export function getBackup(database: SQLiteDatabase) {
  const backup = backups.get(database) ?? createBackup();
  backups.set(database, backup);
  return backup;
}

export function recordBackupResult(backup: Backup, hasFailed: boolean) {
  backup.hasFailed = hasFailed;
  backup.listeners.forEach((notify) => notify());
}

/** Call it after deleting the data: nothing is left to upload, so the last failure no longer matters. */
export function forgetBackupFailure(database: SQLiteDatabase) {
  recordBackupResult(getBackup(database), false);
}

function createBackup(): Backup {
  return { isRequested: false, hasFailed: false, listeners: new Set() };
}
