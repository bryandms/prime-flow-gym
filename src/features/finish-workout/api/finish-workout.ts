import type { SQLiteDatabase } from 'expo-sqlite';

import { completeStopwatch, updateRestAlert, type Workout } from '@/entities/workout';
import { saveWithBackup } from '@/shared/sync';
import type { WeightUnit } from '@/shared/weight';

/**
 * With the time done in the set of the stopwatch, if there is one. The workout is backed up now,
 * because one in progress exists only on its device.
 */
export async function finishWorkout(database: SQLiteDatabase, workout: Workout) {
  await saveWithBackup(database, async () => {
    await completeStopwatch(database, workout.id);
    const now = new Date().toISOString();
    const { changes } = await database.runAsync(
      `UPDATE workouts
       SET finished_at = $now, updated_at = $now
       WHERE id = $id AND finished_at IS NULL`,
      { $id: workout.id, $now: now },
    );
    if (changes === 0) return [];

    await keepChosenUnits(database, { workoutId: workout.id, now });
    return listRows(workout);
  });
  updateRestAlert(database);
}

/**
 * A set left undone can be corrected later, and only this phone knows the chosen unit. One with a
 * planned weight keeps the unit of that weight.
 */
async function keepChosenUnits(
  database: SQLiteDatabase,
  { workoutId, now }: { workoutId: string; now: string },
) {
  const exercises = await database.getAllAsync<{ id: string; chosenUnit: WeightUnit }>(
    `SELECT id, chosen_unit AS chosenUnit FROM workout_exercises
     WHERE workout_id = ? AND chosen_unit IS NOT NULL`,
    [workoutId],
  );
  for (const { id, chosenUnit } of exercises) {
    await database.runAsync(
      `UPDATE workout_sets
       SET weight_unit = $chosenUnit, updated_at = $now
       WHERE workout_exercise_id = $id AND completed_at IS NULL AND planned_weight IS NULL`,
      { $id: id, $chosenUnit: chosenUnit, $now: now },
    );
  }
}

function listRows({ id, exercises }: Workout) {
  const sets = exercises.flatMap((exercise) => exercise.sets);
  const skippedExercises = exercises.filter(({ incident }) => incident !== null);
  return [
    { table: 'workouts', id },
    ...exercises.map((exercise) => ({ table: 'workout_exercises', id: exercise.id })),
    ...sets.map((set) => ({ table: 'workout_sets', id: set.id })),
    // An incident has the id of its exercise.
    ...skippedExercises.map((exercise) => ({ table: 'workout_incidents', id: exercise.id })),
  ];
}
