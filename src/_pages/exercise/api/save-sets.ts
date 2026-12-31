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
 * values meanwhile, which the user never saw. A weight and its unit are always saved together.
 */
export async function saveSets(database: SQLiteDatabase, { loaded, edited }: EditedExercise) {
  const now = new Date().toISOString();
  const keptIds = new Set(edited.sets.map(({ savedId }) => savedId));
  const removedSets = loaded.sets.filter(({ id }) => !keptIds.has(id));
  const newSets = edited.sets
    .filter(({ savedId }) => savedId === undefined)
    .map((set) => ({ ...set, id: randomUUID() }));
  const setChanges = listSetChanges({ loaded, edited });

  await saveWithBackup(database, async () => {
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

    const changedExercises =
      edited.restSeconds === loaded.restSeconds
        ? []
        : await changeRest(database, { id: loaded.id, restSeconds: edited.restSeconds, now });

    return [
      ...changedExercises.map(({ id }) => ({ table: 'routine_exercises', id })),
      ...[...changedSets, ...newSets].map(({ id }) => ({ table: 'planned_sets', id })),
    ];
  });
}

/** The result is the reps or the time of the set, or the mark that takes their place. */
type SetChange = SavedSet & { hasNewResult: boolean; hasNewWeight: boolean };

function listSetChanges({ loaded, edited }: EditedExercise): SetChange[] {
  const editedSets = new Map(edited.sets.map((set) => [set.savedId, set]));
  return loaded.sets.flatMap(({ id, reps, duration, isToFailure, weight, weightUnit }) => {
    const editedSet = editedSets.get(id);
    if (!editedSet) return [];

    const hasNewResult =
      editedSet.reps !== reps ||
      editedSet.duration !== duration ||
      editedSet.isToFailure !== isToFailure;
    const hasNewWeight = editedSet.weight !== weight || editedSet.weightUnit !== weightUnit;
    if (!hasNewResult && !hasNewWeight) return [];
    return [{ ...editedSet, id, hasNewResult, hasNewWeight }];
  });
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
  {
    id,
    reps,
    duration,
    isToFailure,
    weight,
    weightUnit,
    hasNewResult,
    hasNewWeight,
    now,
  }: SetChange & { now: string },
) {
  return database.getAllAsync<ChangedRow>(
    `UPDATE planned_sets
     SET reps = iif($hasNewResult, $reps, reps),
       duration_seconds = iif($hasNewResult, $duration, duration_seconds),
       is_to_failure = iif($hasNewResult, $isToFailure, is_to_failure),
       weight = iif($hasNewWeight, $weight, weight),
       weight_unit = iif($hasNewWeight, $weightUnit, weight_unit),
       updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id AND deleted_at IS NULL
     RETURNING id`,
    {
      $id: id,
      $reps: reps,
      $duration: duration,
      $isToFailure: isToFailure ? 1 : 0,
      $weight: weight,
      $weightUnit: weightUnit,
      $hasNewResult: hasNewResult ? 1 : 0,
      $hasNewWeight: hasNewWeight ? 1 : 0,
      $now: now,
    },
  );
}

type RestChange = Pick<SavedExercise, 'id' | 'restSeconds'> & { now: string };

function changeRest(database: SQLiteDatabase, { id, restSeconds, now }: RestChange) {
  return database.getAllAsync<ChangedRow>(
    `UPDATE routine_exercises
     SET rest_seconds = $restSeconds, updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id AND deleted_at IS NULL
     RETURNING id`,
    { $id: id, $restSeconds: restSeconds, $now: now },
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
