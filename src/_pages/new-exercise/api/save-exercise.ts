import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { addPlannedSet, type SetsValues } from '@/entities/exercise';
import type { ExerciseType } from '@/shared/exercise-type';
import { saveWithBackup } from '@/shared/sync';

type NewExercise = SetsValues & { routineId: string; name: string; type: ExerciseType };

/** Saves the exercise at the end of the routine. */
export async function saveExercise(
  database: SQLiteDatabase,
  { routineId, name, type, sets, restSeconds }: NewExercise,
) {
  const exerciseId = randomUUID();
  const routineExerciseId = randomUUID();
  const plannedSets = sets.map((set, index) => ({ ...set, id: randomUUID(), position: index + 1 }));
  const now = new Date().toISOString();

  await saveWithBackup(database, async () => {
    await database.runAsync(
      `INSERT INTO exercises (id, name, type, created_at, updated_at)
       VALUES ($id, $name, $type, $now, $now)`,
      { $id: exerciseId, $name: name, $type: type, $now: now },
    );
    await database.runAsync(
      `INSERT INTO routine_exercises
         (id, routine_id, exercise_id, position, rest_seconds, created_at, updated_at)
       SELECT $id, $routineId, $exerciseId, coalesce(max(position), 0) + 1, $restSeconds, $now, $now
       FROM routine_exercises
       WHERE routine_id = $routineId`,
      {
        $id: routineExerciseId,
        $routineId: routineId,
        $exerciseId: exerciseId,
        $restSeconds: restSeconds,
        $now: now,
      },
    );
    for (const plannedSet of plannedSets) {
      await addPlannedSet(database, { ...plannedSet, routineExerciseId, createdAt: now });
    }
    return [
      { table: 'exercises', id: exerciseId },
      { table: 'routine_exercises', id: routineExerciseId },
      ...plannedSets.map(({ id }) => ({ table: 'planned_sets', id })),
    ];
  });
}
