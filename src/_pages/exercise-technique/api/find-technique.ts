import type { SQLiteDatabase } from 'expo-sqlite';

import type { Technique } from '@/entities/exercise';

/** An exercise with its technique, opened from a routine that has it. */
export type SavedTechnique = Technique & {
  exerciseId: string;
  exerciseName: string;
  /** Only from the routine. */
  isRemoved: boolean;
  isRoutineDeleted: boolean;
};

type TechniqueRow = Omit<SavedTechnique, 'isRemoved' | 'isRoutineDeleted'> & {
  isRemoved: number;
  isRoutineDeleted: number;
};

export async function findTechnique(
  database: SQLiteDatabase,
  routineExerciseId: string,
): Promise<SavedTechnique> {
  const technique = await database.getFirstAsync<TechniqueRow>(
    `SELECT exercises.id AS exerciseId, exercises.name AS exerciseName, exercises.instructions,
       exercises.video_url AS videoUrl, exercises.notes,
       routine_exercises.deleted_at IS NOT NULL AS isRemoved,
       routines.deleted_at IS NOT NULL AS isRoutineDeleted
     FROM routine_exercises
     JOIN exercises ON exercises.id = routine_exercises.exercise_id
     JOIN routines ON routines.id = routine_exercises.routine_id
     WHERE routine_exercises.id = ?`,
    [routineExerciseId],
  );
  if (!technique) throw new Error('The exercise does not exist.');
  return {
    ...technique,
    isRemoved: technique.isRemoved === 1,
    isRoutineDeleted: technique.isRoutineDeleted === 1,
  };
}
