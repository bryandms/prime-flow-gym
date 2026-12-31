import type { SQLiteDatabase } from 'expo-sqlite';

import type { SetsValues } from '@/entities/exercise';
import { saveWithBackup } from '@/shared/sync';

import { addToRoutine } from './add-to-routine';

type ReusedExercise = SetsValues & { routineId: string; exerciseId: string };

/** Adds a saved exercise at the end of the routine, without changing the exercise. */
export async function reuseExercise(database: SQLiteDatabase, exercise: ReusedExercise) {
  const createdAt = new Date().toISOString();
  await saveWithBackup(database, () => addToRoutine(database, { ...exercise, createdAt }));
}
