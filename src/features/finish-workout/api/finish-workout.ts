import type { SQLiteDatabase } from 'expo-sqlite';

import { completeStopwatch, updateRestAlert, type Workout } from '@/entities/workout';
import { saveWithBackup } from '@/shared/sync';

/**
 * With the time done in the set of the stopwatch, if there is one. The workout is backed up now,
 * because one in progress exists only on its device.
 */
export async function finishWorkout(database: SQLiteDatabase, workout: Workout) {
  await saveWithBackup(database, async () => {
    await completeStopwatch(database, workout.id);
    const { changes } = await database.runAsync(
      `UPDATE workouts
       SET finished_at = $now, updated_at = $now
       WHERE id = $id AND finished_at IS NULL`,
      { $id: workout.id, $now: new Date().toISOString() },
    );
    return changes === 0 ? [] : listRows(workout);
  });
  updateRestAlert(database);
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
