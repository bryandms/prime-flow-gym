import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { addPlannedSet, type SetsValues, type WeightUnit } from '@/entities/exercise';
import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

type SavedSets = SetsValues & { routineExerciseId: string };

/** Only the rows that end up different are written and backed up. */
export async function saveSets(
  database: SQLiteDatabase,
  { routineExerciseId, weightUnit, sets }: SavedSets,
) {
  const now = new Date().toISOString();
  const placedSets = sets.map((set, index) => ({ ...set, position: index + 1 }));
  const keptSets = placedSets.flatMap(({ savedId, ...set }) =>
    savedId === undefined ? [] : [{ ...set, id: savedId }],
  );
  const newSets = placedSets
    .filter(({ savedId }) => savedId === undefined)
    .map((set) => ({ ...set, id: randomUUID() }));

  await saveWithBackup(database, async () => {
    const changedExercises = await changeWeightUnit(database, {
      routineExerciseId,
      weightUnit,
      now,
    });
    const removedSets = await removeMissingSets(database, {
      routineExerciseId,
      keptIds: keptSets.map(({ id }) => id),
      now,
    });
    const changedSets: ChangedRow[] = [];
    for (const set of keptSets) {
      changedSets.push(...(await changeSet(database, { ...set, now })));
    }
    for (const set of newSets) {
      await addPlannedSet(database, { ...set, routineExerciseId, createdAt: now });
    }
    return [
      ...changedExercises.map(({ id }) => ({ table: 'routine_exercises', id })),
      ...[...removedSets, ...changedSets, ...newSets].map(({ id }) => ({
        table: 'planned_sets',
        id,
      })),
    ];
  });
}

type ChangedRow = { id: string };
type UnitChange = { routineExerciseId: string; weightUnit: WeightUnit; now: string };

function changeWeightUnit(
  database: SQLiteDatabase,
  { routineExerciseId, weightUnit, now }: UnitChange,
) {
  return database.getAllAsync<ChangedRow>(
    `UPDATE routine_exercises
     SET weight_unit = $weightUnit, updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id AND weight_unit <> $weightUnit
     RETURNING id`,
    { $id: routineExerciseId, $weightUnit: weightUnit, $now: now },
  );
}

type MissingSets = { routineExerciseId: string; keptIds: string[]; now: string };

/** Keeps the rows marked as deleted: the backup needs them, and a recovery cannot bring them back. */
function removeMissingSets(
  database: SQLiteDatabase,
  { routineExerciseId, keptIds, now }: MissingSets,
) {
  return database.getAllAsync<ChangedRow>(
    `UPDATE planned_sets
     SET deleted_at = $now, updated_at = ${NEXT_UPDATE_DATE}
     WHERE routine_exercise_id = $routineExerciseId
       AND deleted_at IS NULL
       AND id NOT IN (SELECT value FROM json_each($keptIds))
     RETURNING id`,
    { $routineExerciseId: routineExerciseId, $keptIds: JSON.stringify(keptIds), $now: now },
  );
}

type KeptSet = { id: string; position: number; reps: number; weight: number | null };

function changeSet(
  database: SQLiteDatabase,
  { id, position, reps, weight, now }: KeptSet & { now: string },
) {
  return database.getAllAsync<ChangedRow>(
    `UPDATE planned_sets
     SET position = $position, reps = $reps, weight = $weight, updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id AND (position, reps, weight) IS NOT ($position, $reps, $weight)
     RETURNING id`,
    { $id: id, $position: position, $reps: reps, $weight: weight, $now: now },
  );
}
