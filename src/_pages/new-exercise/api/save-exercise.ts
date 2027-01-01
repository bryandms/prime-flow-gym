import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { SetsValues, Technique } from '@/entities/exercise';
import type { ExerciseType } from '@/shared/exercise-type';
import { saveWithBackup } from '@/shared/sync';

import { addToRoutine } from './add-to-routine';

type NewExercise = SetsValues & Technique & { routineId: string; name: string; type: ExerciseType };

/** Saves the exercise at the end of the routine. */
export async function saveExercise(
  database: SQLiteDatabase,
  { name, type, instructions, videoUrl, notes, ...routinePlace }: NewExercise,
) {
  const exerciseId = randomUUID();
  const createdAt = new Date().toISOString();

  await saveWithBackup(database, async () => {
    await database.runAsync(
      `INSERT INTO exercises
         (id, name, type, instructions, video_url, notes, created_at, updated_at)
       VALUES ($id, $name, $type, $instructions, $videoUrl, $notes, $createdAt, $createdAt)`,
      {
        $id: exerciseId,
        $name: name,
        $type: type,
        $instructions: instructions,
        $videoUrl: videoUrl,
        $notes: notes,
        $createdAt: createdAt,
      },
    );
    const addedRows = await addToRoutine(database, {
      ...routinePlace,
      routineExerciseId: randomUUID(),
      exerciseId,
      createdAt,
    });
    return [{ table: 'exercises', id: exerciseId }, ...addedRows];
  });
}
