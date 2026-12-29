import type { SQLiteDatabase } from 'expo-sqlite';

export type Routine = { id: string; name: string; createdAt: string };

export const ROUTINES_PER_PAGE = 20;

type ListOptions = { previousRoutine?: Routine; limit?: number };

export function listRoutines(
  database: SQLiteDatabase,
  { previousRoutine, limit = ROUTINES_PER_PAGE }: ListOptions = {},
) {
  return database.getAllAsync<Routine>(
    `SELECT id, name, created_at AS createdAt
     FROM routines
     WHERE $previousId IS NULL OR (created_at, id) < ($previousCreatedAt, $previousId)
     ORDER BY created_at DESC, id DESC
     LIMIT $limit`,
    {
      $previousCreatedAt: previousRoutine?.createdAt ?? null,
      $previousId: previousRoutine?.id ?? null,
      $limit: limit,
    },
  );
}
