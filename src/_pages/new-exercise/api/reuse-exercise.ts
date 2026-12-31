import type { SQLiteDatabase } from 'expo-sqlite';

import type { SetsValues } from '@/entities/exercise';
import { saveWithBackup } from '@/shared/sync';

import { addToRoutine } from './add-to-routine';
import { findSavedExercise, type RoutinePlace } from './find-saved-exercise';

type ReusedExercise = SetsValues & RoutinePlace;

/** Adds a saved exercise at the end of the routine, unless a download already brought it there. */
export async function reuseExercise(database: SQLiteDatabase, exercise: ReusedExercise) {
  const createdAt = new Date().toISOString();
  await saveWithBackup(database, async () => {
    const { isInRoutine } = await findSavedExercise(database, exercise);
    if (isInRoutine) throw new Error('The exercise is already in the routine.');
    return addToRoutine(database, { ...exercise, createdAt });
  });
}
