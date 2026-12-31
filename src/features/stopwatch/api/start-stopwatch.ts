import type { SQLiteDatabase } from 'expo-sqlite';

import { askForAlertPermission, updateRestAlert, type Stopwatch } from '@/entities/workout';
import { addSeconds, runInTransaction } from '@/shared/database';

type NewStopwatch = Pick<Stopwatch, 'setId' | 'target' | 'weight'> & { workoutId: string };

/** Ends the rest. Fails if there is another stopwatch. */
export async function startStopwatch(
  database: SQLiteDatabase,
  { workoutId, setId, target, weight }: NewStopwatch,
) {
  const { changes } = await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workouts
       SET stopwatch_set_id = $setId, stopwatch_target_seconds = $target,
         stopwatch_weight = $weight, stopwatch_ends_at = ${addSeconds('$now', '$target')},
         rest_exercise_id = NULL, rest_ends_at = NULL
       WHERE id = $workoutId AND finished_at IS NULL AND stopwatch_set_id IS NULL`,
      {
        $workoutId: workoutId,
        $setId: setId,
        $target: target,
        $weight: weight,
        $now: new Date().toISOString(),
      },
    ),
  );
  if (changes === 0) throw new Error('The workout cannot start a stopwatch.');
  updateRestAlert(database);
  askForAlertPermission(database);
}
