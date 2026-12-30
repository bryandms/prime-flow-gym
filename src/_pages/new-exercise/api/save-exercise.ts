import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { WeightUnit } from '@/entities/exercise';
import { saveWithBackup } from '@/shared/sync';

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
  const plannedSets = sets.map((set, index) => ({ ...set, id: randomUUID(), position: index + 1 }));
  const now = new Date().toISOString();

  await saveWithBackup(database, async () => {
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
    for (const { id, position, reps, weight } of plannedSets) {
      await database.runAsync(
        `INSERT INTO planned_sets
           (id, routine_exercise_id, position, reps, weight, created_at, updated_at)
         VALUES ($id, $routineExerciseId, $position, $reps, $weight, $now, $now)`,
        {
          $id: id,
          $routineExerciseId: routineExerciseId,
          $position: position,
          $reps: reps,
          $weight: weight,
          $now: now,
        },
      );
    }
    return [
      { table: 'exercises', id: exerciseId },
      { table: 'routine_exercises', id: routineExerciseId },
      ...plannedSets.map(({ id }) => ({ table: 'planned_sets', id })),
    ];
  });
}
