import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { addPlannedSet, type SetsValues } from '@/entities/exercise';
import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

import type { SavedExercise, SavedSet } from './find-exercise';

type EditedExercise = { loaded: SavedExercise; edited: SetsValues };
type ChangedRow = { id: string };

/**
 * Writes only what the user changed since the exercise was loaded: a download may have saved newer
 * values meanwhile, which the user never saw. A weight takes its unit with it.
 */
export async function saveSets(database: SQLiteDatabase, { loaded, edited }: EditedExercise) {
  const now = new Date().toISOString();
  const keptIds = new Set(edited.sets.map(({ savedId }) => savedId));
  const removedSets = loaded.sets.filter(({ id }) => !keptIds.has(id));
  const newSets = edited.sets
    .filter(({ savedId }) => savedId === undefined)
    .map(({ reps, weight }) => ({ id: randomUUID(), reps, weight }));
  const setChanges = listSetChanges({ loaded, edited });
  // A weight means nothing without its unit, which another device may have changed meanwhile.
  const hasWrittenWeights =
    setChanges.some(({ hasNewWeight, weight }) => hasNewWeight && weight !== null) ||
    newSets.some(({ weight }) => weight !== null);

  await saveWithBackup(database, async () => {
    const changedExercises: ChangedRow[] = [];
    if (edited.weightUnit !== loaded.weightUnit || hasWrittenWeights) {
      changedExercises.push(
        ...(await saveWeightUnit(database, {
          id: loaded.id,
          weightUnit: edited.weightUnit,
          now,
        })),
      );
    }

    const changedSets: ChangedRow[] = [];
    for (const { id } of removedSets) {
      changedSets.push(...(await removeSet(database, { id, now })));
    }
    for (const change of setChanges) {
      changedSets.push(...(await changeSet(database, { ...change, now })));
    }

    // Removing a set leaves a gap, so the other sets do not change.
    const lastPosition = await findLastPosition(database, loaded.id);
    for (const [index, set] of newSets.entries()) {
      await addPlannedSet(database, {
        ...set,
        routineExerciseId: loaded.id,
        position: lastPosition + index + 1,
        createdAt: now,
      });
    }

    return [
      ...changedExercises.map(({ id }) => ({ table: 'routine_exercises', id })),
      ...[...changedSets, ...newSets].map(({ id }) => ({ table: 'planned_sets', id })),
    ];
  });
}

type SetChange = SavedSet & { hasNewReps: boolean; hasNewWeight: boolean };

function listSetChanges({ loaded, edited }: EditedExercise): SetChange[] {
  const editedSets = new Map(edited.sets.map((set) => [set.savedId, set]));
  return loaded.sets.flatMap(({ id, reps, weight }) => {
    const editedSet = editedSets.get(id);
    if (!editedSet) return [];

    const hasNewReps = editedSet.reps !== reps;
    const hasNewWeight = editedSet.weight !== weight;
    if (!hasNewReps && !hasNewWeight) return [];
    return [{ id, reps: editedSet.reps, weight: editedSet.weight, hasNewReps, hasNewWeight }];
  });
}

type UnitChange = Pick<SavedExercise, 'id' | 'weightUnit'> & { now: string };

function saveWeightUnit(database: SQLiteDatabase, { id, weightUnit, now }: UnitChange) {
  return database.getAllAsync<ChangedRow>(
    `UPDATE routine_exercises
     SET weight_unit = $weightUnit, updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id AND deleted_at IS NULL
     RETURNING id`,
    { $id: id, $weightUnit: weightUnit, $now: now },
  );
}

/** Keeps the row marked as deleted: the backup needs it, and a recovery cannot bring it back. */
function removeSet(database: SQLiteDatabase, { id, now }: { id: string; now: string }) {
  return database.getAllAsync<ChangedRow>(
    `UPDATE planned_sets
     SET deleted_at = $now, updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id AND deleted_at IS NULL
     RETURNING id`,
    { $id: id, $now: now },
  );
}

function changeSet(
  database: SQLiteDatabase,
  { id, reps, weight, hasNewReps, hasNewWeight, now }: SetChange & { now: string },
) {
  return database.getAllAsync<ChangedRow>(
    `UPDATE planned_sets
     SET reps = iif($hasNewReps, $reps, reps),
       weight = iif($hasNewWeight, $weight, weight),
       updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id AND deleted_at IS NULL
     RETURNING id`,
    {
      $id: id,
      $reps: reps,
      $weight: weight,
      $hasNewReps: hasNewReps ? 1 : 0,
      $hasNewWeight: hasNewWeight ? 1 : 0,
      $now: now,
    },
  );
}

async function findLastPosition(database: SQLiteDatabase, routineExerciseId: string) {
  const row = await database.getFirstAsync<{ position: number }>(
    `SELECT coalesce(max(position), 0) AS position
     FROM planned_sets
     WHERE routine_exercise_id = ? AND deleted_at IS NULL`,
    [routineExerciseId],
  );
  return row?.position ?? 0;
}
