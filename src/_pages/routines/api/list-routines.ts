import type { SQLiteDatabase } from 'expo-sqlite';

export type Routine = { id: string; name: string; createdAt: string };

export const ROUTINES_PER_PAGE = 20;

type ListOptions = { isAvailable: boolean; previousRoutine?: Routine; limit?: number };

export function listRoutines(
  database: SQLiteDatabase,
  { isAvailable, previousRoutine, limit = ROUTINES_PER_PAGE }: ListOptions,
) {
  return database.getAllAsync<Routine>(
    `SELECT id, name, created_at AS createdAt
     FROM routines
     WHERE deleted_at IS NULL
       AND is_available = $isAvailable
       AND ($previousId IS NULL OR (created_at, id) < ($previousCreatedAt, $previousId))
     ORDER BY created_at DESC, id DESC
     LIMIT $limit`,
    {
      $isAvailable: isAvailable ? 1 : 0,
      $previousCreatedAt: previousRoutine?.createdAt ?? null,
      $previousId: previousRoutine?.id ?? null,
      $limit: limit,
    },
  );
}
