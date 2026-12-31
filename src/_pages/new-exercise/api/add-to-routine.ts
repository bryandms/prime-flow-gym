import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { addPlannedSet, type SetsValues } from '@/entities/exercise';

import type { RoutinePlace } from './find-saved-exercise';

type NewPlace = SetsValues & RoutinePlace & { createdAt: string };

/** Runs in the transaction of its caller. Places the exercise last and returns the added rows. */
export async function addToRoutine(
  database: SQLiteDatabase,
  { routineExerciseId, routineId, exerciseId, sets, restSeconds, createdAt }: NewPlace,
) {
  const plannedSets = sets.map((set, index) => ({ ...set, id: randomUUID(), position: index + 1 }));

  await database.runAsync(
    `INSERT INTO routine_exercises
       (id, routine_id, exercise_id, position, rest_seconds, created_at, updated_at)
     SELECT $id, $routineId, $exerciseId, coalesce(max(position), 0) + 1, $restSeconds,
       $createdAt, $createdAt
     FROM routine_exercises
     WHERE routine_id = $routineId`,
    {
      $id: routineExerciseId,
      $routineId: routineId,
      $exerciseId: exerciseId,
      $restSeconds: restSeconds,
      $createdAt: createdAt,
    },
  );
  for (const plannedSet of plannedSets) {
    await addPlannedSet(database, { ...plannedSet, routineExerciseId, createdAt });
  }
  return [
    { table: 'routine_exercises', id: routineExerciseId },
    ...plannedSets.map(({ id }) => ({ table: 'planned_sets', id })),
  ];
}
