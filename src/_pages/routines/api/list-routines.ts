import type { SQLiteDatabase } from 'expo-sqlite';

export type Routine = {
  id: string;
  name: string;
  createdAt: string;
  /** Only the exercises with sets, which are the ones a workout has. */
  exerciseCount: number;
  setCount: number;
};

export const ROUTINES_PER_PAGE = 20;

type ListOptions = { isAvailable: boolean; previousRoutine?: Routine; limit?: number };

export function listRoutines(
  database: SQLiteDatabase,
  { isAvailable, previousRoutine, limit = ROUTINES_PER_PAGE }: ListOptions,
) {
  return database.getAllAsync<Routine>(
    `SELECT routines.id, routines.name, routines.created_at AS createdAt,
       count(DISTINCT planned_sets.routine_exercise_id) AS exerciseCount,
       count(planned_sets.id) AS setCount
     FROM routines
     LEFT JOIN routine_exercises ON routine_exercises.routine_id = routines.id
       AND routine_exercises.deleted_at IS NULL
     LEFT JOIN planned_sets ON planned_sets.routine_exercise_id = routine_exercises.id
       AND planned_sets.deleted_at IS NULL
     WHERE routines.deleted_at IS NULL
       AND routines.is_available = $isAvailable
       AND ($previousId IS NULL
         OR (routines.created_at, routines.id) < ($previousCreatedAt, $previousId))
     GROUP BY routines.id
     ORDER BY routines.created_at DESC, routines.id DESC
     LIMIT $limit`,
    {
      $isAvailable: isAvailable ? 1 : 0,
      $previousCreatedAt: previousRoutine?.createdAt ?? null,
      $previousId: previousRoutine?.id ?? null,
      $limit: limit,
    },
  );
}
