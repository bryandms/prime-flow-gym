import type { SQLiteDatabase } from 'expo-sqlite';

import { replaceRest } from '@/entities/workout';
import { runInTransaction } from '@/shared/database';

/** After completing that set now. Returns whether the rest started. */
export function startRest(
  database: SQLiteDatabase,
  completedSet: { workoutId: string; setId: string },
) {
  return runInTransaction(database, () =>
    replaceRest(database, { ...completedSet, completedAt: new Date().toISOString() }),
  );
}
