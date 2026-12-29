import type { SQLiteDatabase } from 'expo-sqlite';

export type Routine = { id: string; name: string; createdAt: string };

const PAGE_SIZE = 20;

export function listRoutines(database: SQLiteDatabase, previousRoutine?: Routine) {
  return database.getAllAsync<Routine>(
    `SELECT id, name, created_at AS createdAt
     FROM routines
     WHERE $previousCreatedAt IS NULL OR created_at < $previousCreatedAt
     ORDER BY created_at DESC
     LIMIT $pageSize`,
    { $previousCreatedAt: previousRoutine?.createdAt ?? null, $pageSize: PAGE_SIZE },
  );
}
