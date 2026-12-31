import type { SQLiteDatabase } from 'expo-sqlite';

import type { SavedExercise } from './list-saved-exercises';

export type RoutinePlace = { routineExerciseId: string; routineId: string; exerciseId: string };

/** That place does not count as being in the routine, so saving it never looks like a duplicate. */
export async function findSavedExercise(
  database: SQLiteDatabase,
  { routineExerciseId, routineId, exerciseId }: RoutinePlace,
) {
  const exercise = await database.getFirstAsync<
    Pick<SavedExercise, 'name' | 'type'> & { isInRoutine: number }
  >(
    `SELECT name, type, EXISTS (
       SELECT 1 FROM routine_exercises
       WHERE routine_exercises.exercise_id = exercises.id
         AND routine_exercises.routine_id = $routineId
         AND routine_exercises.id <> $routineExerciseId
         AND routine_exercises.deleted_at IS NULL
     ) AS isInRoutine
     FROM exercises
     WHERE id = $exerciseId`,
    { $routineExerciseId: routineExerciseId, $routineId: routineId, $exerciseId: exerciseId },
  );
  if (!exercise) throw new Error(`There is no exercise ${exerciseId}.`);
  return { ...exercise, isInRoutine: exercise.isInRoutine === 1 };
}
