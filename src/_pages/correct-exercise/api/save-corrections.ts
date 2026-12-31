import type { SQLiteDatabase } from 'expo-sqlite';

import type { SetsValues } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';
import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

type CorrectedSet = SetsValues['sets'][number];
type CorrectedExercise = { loaded: WorkoutExercise; corrected: SetsValues };

/** Writes only the sets that the user changed, each one whole: that is how the newest one wins. */
export async function saveCorrections(
  database: SQLiteDatabase,
  { loaded, corrected }: CorrectedExercise,
) {
  const now = new Date().toISOString();
  const loadedSets = new Map(loaded.sets.map((set) => [set.id, set]));
  const changedSets = corrected.sets.flatMap(({ savedId, reps, weight }) => {
    const loadedSet = savedId === undefined ? undefined : loadedSets.get(savedId);
    if (!loadedSet) return [];

    const hasChanged = reps !== loadedSet.reps || weight !== loadedSet.weight;
    return hasChanged ? [{ id: loadedSet.id, reps, weight }] : [];
  });

  await saveWithBackup(database, async () => {
    for (const set of changedSets) await correctSet(database, { ...set, now });
    return changedSets.map(({ id }) => ({ table: 'workout_sets', id }));
  });
}

type SetCorrection = Pick<CorrectedSet, 'reps' | 'weight'> & { id: string; now: string };

function correctSet(database: SQLiteDatabase, { id, reps, weight, now }: SetCorrection) {
  return database.runAsync(
    `UPDATE workout_sets
     SET reps = $reps, weight = $weight, updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id`,
    { $id: id, $reps: reps, $weight: weight, $now: now },
  );
}
