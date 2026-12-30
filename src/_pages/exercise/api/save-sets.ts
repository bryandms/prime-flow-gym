import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { addPlannedSet, type SetsValues, type WeightUnit } from '@/entities/exercise';
import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

type SavedSets = SetsValues & { routineExerciseId: string };
type PlacedSet = SetsValues['sets'][number] & { position: number };

export async function saveSets(
  database: SQLiteDatabase,
  { routineExerciseId, weightUnit, sets }: SavedSets,
) {
  const now = new Date().toISOString();
  const keptIds = sets.flatMap(({ savedId }) => savedId ?? []);

  await saveWithBackup(database, async () => {
    await changeWeightUnit(database, { routineExerciseId, weightUnit, now });
    await removeMissingSets(database, { routineExerciseId, keptIds, now });
    for (const [index, set] of sets.entries()) {
      const placedSet = { ...set, position: index + 1 };
      if (set.savedId === undefined) {
        await addPlannedSet(database, {
          ...placedSet,
          id: randomUUID(),
          routineExerciseId,
          createdAt: now,
        });
      } else {
        await changeSet(database, { ...placedSet, now });
      }
    }
    return [];
  });
}

type UnitChange = { routineExerciseId: string; weightUnit: WeightUnit; now: string };

function changeWeightUnit(
  database: SQLiteDatabase,
  { routineExerciseId, weightUnit, now }: UnitChange,
) {
  return database.runAsync(
    `UPDATE routine_exercises
     SET weight_unit = $weightUnit, updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id`,
    { $id: routineExerciseId, $weightUnit: weightUnit, $now: now },
  );
}

type MissingSets = { routineExerciseId: string; keptIds: string[]; now: string };

/** Keeps the rows marked as deleted: the backup needs them. */
function removeMissingSets(
  database: SQLiteDatabase,
  { routineExerciseId, keptIds, now }: MissingSets,
) {
  return database.runAsync(
    `UPDATE planned_sets
     SET deleted_at = $now, updated_at = ${NEXT_UPDATE_DATE}
     WHERE routine_exercise_id = $routineExerciseId
       AND deleted_at IS NULL
       AND id NOT IN (SELECT value FROM json_each($keptIds))`,
    { $routineExerciseId: routineExerciseId, $keptIds: JSON.stringify(keptIds), $now: now },
  );
}

function changeSet(
  database: SQLiteDatabase,
  { savedId, position, reps, weight, now }: PlacedSet & { now: string },
) {
  return database.runAsync(
    `UPDATE planned_sets
     SET position = $position, reps = $reps, weight = $weight, updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id`,
    { $id: savedId!, $position: position, $reps: reps, $weight: weight, $now: now },
  );
}
