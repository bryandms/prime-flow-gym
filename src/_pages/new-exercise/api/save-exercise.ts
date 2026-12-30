import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { WeightUnit } from '@/entities/exercise';
import { runInTransaction } from '@/shared/database';

type PlannedSet = { reps: number; weight: number | null };

type NewExercise = {
  routineId: string;
  name: string;
  weightUnit: WeightUnit;
  sets: PlannedSet[];
};

/** Saves the exercise at the end of the routine. */
export async function saveExercise(
  database: SQLiteDatabase,
  { routineId, name, weightUnit, sets }: NewExercise,
) {
  const exerciseId = randomUUID();
  const routineExerciseId = randomUUID();
  const now = new Date().toISOString();

  await runInTransaction(database, async () => {
    await database.runAsync(
      'INSERT INTO exercises (id, name, created_at, updated_at) VALUES ($id, $name, $now, $now)',
      { $id: exerciseId, $name: name, $now: now },
    );
    await database.runAsync(
      `INSERT INTO routine_exercises
         (id, routine_id, exercise_id, position, weight_unit, created_at, updated_at)
       SELECT $id, $routineId, $exerciseId, coalesce(max(position), 0) + 1, $weightUnit, $now, $now
       FROM routine_exercises
       WHERE routine_id = $routineId`,
      {
        $id: routineExerciseId,
        $routineId: routineId,
        $exerciseId: exerciseId,
        $weightUnit: weightUnit,
        $now: now,
      },
    );
    for (const [index, { reps, weight }] of sets.entries()) {
      await database.runAsync(
        `INSERT INTO planned_sets
           (id, routine_exercise_id, position, reps, weight, created_at, updated_at)
         VALUES ($id, $routineExerciseId, $position, $reps, $weight, $now, $now)`,
        {
          $id: randomUUID(),
          $routineExerciseId: routineExerciseId,
          $position: index + 1,
          $reps: reps,
          $weight: weight,
          $now: now,
        },
      );
    }
  });
}
