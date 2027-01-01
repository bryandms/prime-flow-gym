import type { SQLiteDatabase } from 'expo-sqlite';

import type { Technique } from '@/entities/exercise';

/** An exercise with its technique, opened from a routine that has it. */
export type SavedTechnique = Technique & { exerciseId: string; exerciseName: string };

export async function findTechnique(database: SQLiteDatabase, routineExerciseId: string) {
  const technique = await database.getFirstAsync<SavedTechnique>(
    `SELECT exercises.id AS exerciseId, exercises.name AS exerciseName, exercises.instructions,
       exercises.video_url AS videoUrl, exercises.notes
     FROM routine_exercises
     JOIN exercises ON exercises.id = routine_exercises.exercise_id
     WHERE routine_exercises.id = ?`,
    [routineExerciseId],
  );
  if (!technique) throw new Error('The exercise does not exist.');
  return technique;
}
