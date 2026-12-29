import type { SQLiteDatabase } from 'expo-sqlite';

export type Routine = { id: string; name: string; createdAt: string };

const PAGE_SIZE = 20;

export function listRoutines(database: SQLiteDatabase, previousRoutine?: Routine) {
  return database.getAllAsync<Routine>(
    `SELECT id, name, created_at AS createdAt
     FROM routines
     WHERE $previousId IS NULL OR (created_at, id) < ($previousCreatedAt, $previousId)
     ORDER BY created_at DESC, id DESC
     LIMIT $pageSize`,
    {
      $previousCreatedAt: previousRoutine?.createdAt ?? null,
      $previousId: previousRoutine?.id ?? null,
      $pageSize: PAGE_SIZE,
    },
  );
}
