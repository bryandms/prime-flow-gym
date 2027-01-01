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

function createBackup(): Backup {
  return { isRequested: false, hasFailed: false, listeners: new Set() };
}
