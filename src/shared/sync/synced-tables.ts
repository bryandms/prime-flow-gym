export type SyncedTable = {
  name: string;
  columns: string[];
  /** SQLite saves them as 0 or 1, and Supabase expects true or false. */
  booleanColumns?: string[];
  /**
   * The ones that can change after the row is created, for tables with `updated_at`.
   * If they include `deleted_at`, a deletion always wins. Without them, a row that already exists is never changed, unless
   * `serverWins`.
   */
  editableColumns?: string[];
  /**
   * For rows that the server only adds, so a download replaces the ones of the phone, even if they
   * are not uploaded yet. The server would ignore them, except the changes that these stay for:
   * - `unlessDeleted`: a deletion made on the phone.
   * - `unlessCorrected`: a correction not uploaded yet, dated in `corrected_at`, if it is the newest.
   */
  serverWins?: 'always' | 'unlessDeleted' | 'unlessCorrected';
  /**
   * For rows that the server only adds together with their parent, which is in `table`, and never
   * changes. A download of the parent brings all of them, so the ones of the phone are deleted first:
   * the server can have none. `column` has the id of the parent.
   */
  replacedWithParent?: { table: string; column: string };
};

let syncedTables: SyncedTable[] = [];

/** Parents go before their children, because each row needs its parent to exist. */
export function registerSyncedTables(tables: SyncedTable[]) {
  syncedTables = tables;
}

export function listSyncedTables() {
  return syncedTables;
}
