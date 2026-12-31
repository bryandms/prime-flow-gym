export type SyncedTable = {
  name: string;
  columns: string[];
  /** SQLite saves them as 0 or 1, and Supabase expects true or false. */
  booleanColumns?: string[];
  /**
   * The ones that can change after the row is created, for tables with `updated_at` and
   * `deleted_at`. Without them, a row that already exists is never changed, unless
   * `isServerAlwaysRight`.
   */
  editableColumns?: string[];
  /**
   * For rows that never change on the server. A download replaces the ones of the phone, even if
   * they are not uploaded yet, because the server would ignore them.
   */
  isServerAlwaysRight?: boolean;
};

let syncedTables: SyncedTable[] = [];

/** Parents go before their children, because each row needs its parent to exist. */
export function registerSyncedTables(tables: SyncedTable[]) {
  syncedTables = tables;
}

export function listSyncedTables() {
  return syncedTables;
}
