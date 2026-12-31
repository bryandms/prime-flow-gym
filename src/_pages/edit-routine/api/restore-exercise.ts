import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { addPlannedSet } from '@/entities/exercise';
import { saveWithBackup } from '@/shared/sync';
import type { WeightUnit } from '@/shared/weight';

type SavedSet = { reps: number; weight: number | null; weightUnit: WeightUnit };

/** Adds a copy in the same position: the removal may be backed up, and a deletion always wins. */
export async function restoreExercise(database: SQLiteDatabase, removedId: string) {
  const routineExerciseId = randomUUID();
  const now = new Date().toISOString();

  await saveWithBackup(database, async () => {
    await database.runAsync(
      `INSERT INTO routine_exercises
         (id, routine_id, exercise_id, position, rest_seconds, created_at, updated_at)
       SELECT $id, routine_id, exercise_id, position, rest_seconds, $now, $now
       FROM routine_exercises
       WHERE id = $removedId`,
      { $id: routineExerciseId, $removedId: removedId, $now: now },
    );
    const savedSets = await database.getAllAsync<SavedSet>(
      `SELECT reps, weight, weight_unit AS weightUnit
       FROM planned_sets
       WHERE routine_exercise_id = ? AND deleted_at IS NULL
       ORDER BY position, id`,
      [removedId],
    );
    // Sets with the same position are ordered by id, and the copies have new ids.
    const plannedSets = savedSets.map((set, index) => ({
      ...set,
      id: randomUUID(),
      position: index + 1,
    }));
    for (const plannedSet of plannedSets) {
      await addPlannedSet(database, { ...plannedSet, routineExerciseId, createdAt: now });
    }
    return [
      { table: 'routine_exercises', id: routineExerciseId },
      ...plannedSets.map(({ id }) => ({ table: 'planned_sets', id })),
    ];
  });
}
