import type { SQLiteDatabase } from 'expo-sqlite';

export type RoutineExercise = { id: string; name: string; setCount: number };

/** Two devices can give the same position to different exercises, so the id decides. */
export function listExercises(database: SQLiteDatabase, routineId: string) {
  return database.getAllAsync<RoutineExercise>(
    `SELECT routine_exercises.id, exercises.name, count(planned_sets.id) AS setCount
     FROM routine_exercises
     JOIN exercises ON exercises.id = routine_exercises.exercise_id
     LEFT JOIN planned_sets ON planned_sets.routine_exercise_id = routine_exercises.id
       AND planned_sets.deleted_at IS NULL
     WHERE routine_exercises.routine_id = ? AND routine_exercises.deleted_at IS NULL
     GROUP BY routine_exercises.id
     ORDER BY routine_exercises.position, routine_exercises.id`,
    [routineId],
  );
}
