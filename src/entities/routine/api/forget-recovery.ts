import type { SQLiteDatabase } from 'expo-sqlite';

/** Makes the next visit to the routines download them again. */
export async function forgetRecovery(database: SQLiteDatabase) {
  await database.runAsync('DELETE FROM recoveries');
}
