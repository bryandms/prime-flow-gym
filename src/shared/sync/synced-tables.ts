export type SyncedTable = {
  name: string;
  columns: string[];
  /** SQLite saves them as 0 or 1, and Supabase expects true or false. */
  booleanColumns?: string[];
};

let syncedTables: SyncedTable[] = [];

/** Parents go before their children, because each row needs its parent to exist. */
export function registerSyncedTables(tables: SyncedTable[]) {
  syncedTables = tables;
}

export function listSyncedTables() {
  return syncedTables;
}
