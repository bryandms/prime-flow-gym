/**
 * Replaces the native module behind expo-sqlite, which does not exist in Jest,
 * with Node's own SQLite. Queries run on real files. Only what the app uses is covered.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { constants, DatabaseSync, type SQLOutputValue, type StatementSync } from 'node:sqlite';

type BindParameters = Record<string, string | number | null>;
type RowValues = SQLOutputValue[];

let queriesAllowed = Promise.resolve();
let queriesBeforePause = 0;
const heldQueries = new Map<string, Promise<void>>();
let isMigrationInterrupted = false;

class NativeDatabase {
  connection: DatabaseSync;

  constructor(databasePath: string) {
    this.connection = new DatabaseSync(databasePath, {
      // Off by default in the SQLite of the phone, unlike in Node's.
      enableForeignKeyConstraints: false,
    });
    if (isMigrationInterrupted) this.connection.setAuthorizer(rejectVersionChange);
  }

  async initAsync() {}

  async closeAsync() {
    this.connection.close();
  }

  async execAsync(source: string) {
    this.connection.exec(source);
  }

  async prepareAsync(statement: NativeStatement, source: string) {
    statement.source = source;
    statement.prepared = this.connection.prepare(source);
    statement.prepared.setReturnArrays(true);
  }
}

class NativeStatement {
  prepared!: StatementSync;
  source = '';
  private pendingRows: RowValues[] = [];

  async runAsync(
    database: NativeDatabase,
    parameters: BindParameters,
    _blobParameters: unknown,
    isPositional: boolean,
  ) {
    if (queriesBeforePause > 0) queriesBeforePause--;
    else await queriesAllowed;
    for (const [text, release] of heldQueries) if (this.source.includes(text)) await release;
    const rows = isPositional
      ? this.prepared.all(...Object.values(parameters))
      : this.prepared.all(parameters);
    const [firstRowValues = [], ...pendingRows] = rows as unknown as RowValues[];
    this.pendingRows = pendingRows;

    const result = database.connection
      .prepare('SELECT changes() AS changes, last_insert_rowid() AS lastInsertRowId')
      .get();
    return { ...result, firstRowValues };
  }

  async stepAsync() {
    return this.pendingRows.shift() ?? null;
  }

  async getAllAsync() {
    return this.pendingRows.splice(0);
  }

  async getColumnNamesAsync() {
    return this.prepared.columns().map((column) => column.name);
  }

  async finalizeAsync() {}
}

const nodeSQLite = {
  defaultDatabaseDirectory: createTemporaryDirectory(),
  bundledExtensions: {},
  async ensureDatabasePathExistsAsync() {},
  NativeDatabase,
  NativeStatement,
};

export default nodeSQLite;

export function startWithEmptyDatabase() {
  queriesAllowed = Promise.resolve();
  queriesBeforePause = 0;
  heldQueries.clear();
  isMigrationInterrupted = false;
  nodeSQLite.defaultDatabaseDirectory = createTemporaryDirectory();
}

/** Stops migrations right before they record their version, until the returned function is called. */
export function interruptMigrations() {
  isMigrationInterrupted = true;
  return () => {
    isMigrationInterrupted = false;
  };
}

/** Makes queries wait, like a slow phone would, until the returned function is called. */
export function pauseQueries({ after = 0 } = {}) {
  queriesBeforePause = after;
  const { promise, resolve } = Promise.withResolvers<void>();
  queriesAllowed = promise;
  return resolve;
}

/** Makes only the queries with that text wait, until the returned function is called. */
export function holdQueries(text: string) {
  const { promise, resolve } = Promise.withResolvers<void>();
  heldQueries.set(text, promise);
  return () => {
    heldQueries.delete(text);
    resolve();
  };
}

export function runOnDatabase(source: string) {
  const connection = openConnection();
  connection.exec(source);
  connection.close();
}

export function readFromDatabase(query: string) {
  const connection = openConnection();
  const rows = connection.prepare(query).all();
  connection.close();
  return rows.map((row) => ({ ...row }));
}

function openConnection() {
  return new DatabaseSync(join(nodeSQLite.defaultDatabaseDirectory, 'prime-flow-gym.db'));
}

function rejectVersionChange(action: number, pragma: string | null, value: string | null) {
  const isVersionChange =
    action === constants.SQLITE_PRAGMA && pragma === 'user_version' && value !== null;
  return isVersionChange ? constants.SQLITE_DENY : constants.SQLITE_OK;
}

function createTemporaryDirectory() {
  return mkdtempSync(join(tmpdir(), 'prime-flow-gym-'));
}
