import { runOnDatabase } from './node-sqlite';

/** Leaves the device as the version without rest times did. */
export function returnToVersionWithoutRest() {
  runOnDatabase(`
    ALTER TABLE routine_exercises DROP COLUMN rest_seconds;
    PRAGMA user_version = 13;
  `);
}
