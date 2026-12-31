import type { SQLiteDatabase } from 'expo-sqlite';

import type { SetValues } from '@/entities/exercise';
import type { ExerciseType } from '@/shared/exercise-type';

export type SavedSet = Omit<SetValues, 'savedId'> & { id: string };

export type SavedExercise = {
  id: string;
  name: string;
  type: ExerciseType;
  routineId: string;
  routineName: string;
  /** Null means without rest. */
  restSeconds: number | null;
  sets: SavedSet[];
  isRemoved: boolean;
  isRoutineDeleted: boolean;
};

type ExerciseRow = Pick<
  SavedExercise,
  'name' | 'type' | 'routineId' | 'routineName' | 'restSeconds'
> & {
  isRemoved: number;
  isRoutineDeleted: number;
};

type SetRow = Omit<SavedSet, 'isToFailure'> & { isToFailure: number };

export async function findExercise(
  database: SQLiteDatabase,
  routineExerciseId: string,
): Promise<SavedExercise> {
  const exercise = await database.getFirstAsync<ExerciseRow>(
    `SELECT exercises.name, exercises.type, routines.id AS routineId,
       routines.name AS routineName,
       routine_exercises.rest_seconds AS restSeconds,
       routine_exercises.deleted_at IS NOT NULL AS isRemoved,
       routines.deleted_at IS NOT NULL AS isRoutineDeleted
     FROM routine_exercises
     JOIN exercises ON exercises.id = routine_exercises.exercise_id
     JOIN routines ON routines.id = routine_exercises.routine_id
     WHERE routine_exercises.id = ?`,
    [routineExerciseId],
  );
  if (!exercise) throw new Error('The exercise does not exist.');

  // Two devices can give the same position to different sets, so the id decides.
  const sets = await database.getAllAsync<SetRow>(
    `SELECT id, reps, duration_seconds AS duration, is_to_failure AS isToFailure, weight,
       weight_unit AS weightUnit
     FROM planned_sets
     WHERE routine_exercise_id = ? AND deleted_at IS NULL
     ORDER BY position, id`,
    [routineExerciseId],
  );
  return {
    ...exercise,
    id: routineExerciseId,
    sets: sets.map((set) => ({ ...set, isToFailure: set.isToFailure === 1 })),
    isRemoved: exercise.isRemoved === 1,
    isRoutineDeleted: exercise.isRoutineDeleted === 1,
  };
}
