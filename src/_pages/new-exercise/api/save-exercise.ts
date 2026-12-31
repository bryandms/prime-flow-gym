import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { SetsValues } from '@/entities/exercise';
import type { ExerciseType } from '@/shared/exercise-type';
import { saveWithBackup } from '@/shared/sync';

import { addToRoutine } from './add-to-routine';

type NewExercise = SetsValues & { routineId: string; name: string; type: ExerciseType };

/** Saves the exercise at the end of the routine. */
export async function saveExercise(
  database: SQLiteDatabase,
  { name, type, ...routinePlace }: NewExercise,
) {
  const exerciseId = randomUUID();
  const createdAt = new Date().toISOString();

  await saveWithBackup(database, async () => {
    await database.runAsync(
      `INSERT INTO exercises (id, name, type, created_at, updated_at)
       VALUES ($id, $name, $type, $createdAt, $createdAt)`,
      { $id: exerciseId, $name: name, $type: type, $createdAt: createdAt },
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
