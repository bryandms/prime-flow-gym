import type { SQLiteDatabase } from 'expo-sqlite';

import type { WorkoutExercise, WorkoutSet } from '@/entities/workout';
import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

import type { CorrectionsValues } from '../model/corrections-schema';

type CorrectedExercise = { loaded: WorkoutExercise; corrected: CorrectionsValues };

/**
 * Writes only the sets that the user changed, each one whole: that is how the newest one wins. The
 * sets of both versions are in the same order.
 */
export async function saveCorrections(
  database: SQLiteDatabase,
  { loaded, corrected }: CorrectedExercise,
) {
  const now = new Date().toISOString();
  const changedSets = loaded.sets.flatMap((loadedSet, index) => {
    const { reps, duration, weight } = corrected.sets[index];
    const hasChanged =
      reps !== loadedSet.reps || duration !== loadedSet.duration || weight !== loadedSet.weight;
    return hasChanged ? [{ id: loadedSet.id, reps, duration, weight }] : [];
  });

  await saveWithBackup(database, async () => {
    for (const set of changedSets) await correctSet(database, { ...set, now });
    return changedSets.map(({ id }) => ({ table: 'workout_sets', id }));
  });
}

type SetCorrection = Pick<WorkoutSet, 'id' | 'reps' | 'duration' | 'weight'> & { now: string };

/** A set that is now done takes the date of the end of its workout, not the one of today. */
function correctSet(database: SQLiteDatabase, { id, reps, duration, weight, now }: SetCorrection) {
  return database.runAsync(
    `UPDATE workout_sets
     SET reps = $reps, duration_seconds = $duration, weight = $weight,
       corrected_at = ${NEXT_UPDATE_DATE}, updated_at = ${NEXT_UPDATE_DATE},
       completed_at = iif(coalesce($reps, $duration) IS NULL, NULL, coalesce(completed_at, (
         SELECT workouts.finished_at
         FROM workout_exercises
         JOIN workouts ON workouts.id = workout_exercises.workout_id
         WHERE workout_exercises.id = workout_sets.workout_exercise_id
       )))
     WHERE id = $id`,
    { $id: id, $reps: reps, $duration: duration, $weight: weight, $now: now },
  );
}
