import type { SQLiteDatabase } from 'expo-sqlite';

import type { Stopwatch } from '@/entities/workout';
import { addSeconds, runInTransaction } from '@/shared/database';

type NewStopwatch = Pick<Stopwatch, 'setId' | 'target' | 'weight'> & { workoutId: string };

export async function startStopwatch(
  database: SQLiteDatabase,
  { workoutId, setId, target, weight }: NewStopwatch,
) {
  await runInTransaction(database, () =>
    database.runAsync(
      `UPDATE workouts
       SET stopwatch_set_id = $setId, stopwatch_target_seconds = $target,
         stopwatch_weight = $weight, stopwatch_ends_at = ${addSeconds('$now', '$target')}
       WHERE id = $workoutId AND finished_at IS NULL`,
      {
        $workoutId: workoutId,
        $setId: setId,
        $target: target,
        $weight: weight,
        $now: new Date().toISOString(),
      },
    ),
  );
}
