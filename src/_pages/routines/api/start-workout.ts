import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Technique } from '@/entities/exercise';
import { runInTransaction } from '@/shared/database';
import type { ExerciseType } from '@/shared/exercise-type';
import type { WeightUnit } from '@/shared/weight';

type PlannedExercise = Technique & {
  id: string;
  exerciseId: string;
  name: string;
  type: ExerciseType;
  restSeconds: number | null;
};
type PlannedSet = {
  reps: number | null;
  duration: number | null;
  isToFailure: number;
  weight: number | null;
  weightUnit: WeightUnit;
};

/** Copies the routine as it is now, and returns the id of the workout. */
export async function startWorkout(database: SQLiteDatabase, routineId: string) {
  const workoutId = randomUUID();
  const now = new Date().toISOString();

  await runInTransaction(database, async () => {
    await database.runAsync(
      `INSERT INTO workouts (id, routine_id, routine_name, started_at, created_at, updated_at)
       SELECT $id, id, name, $now, $now, $now FROM routines
       WHERE id = $routineId`,
      { $id: workoutId, $routineId: routineId, $now: now },
    );
    const exercises = await listPlannedExercises(database, routineId);
    if (exercises.length === 0) throw new Error('The routine has no sets to do.');
    for (const [index, exercise] of exercises.entries()) {
      await copyExercise(database, { exercise, workoutId, position: index + 1, now });
    }
  });
  return workoutId;
}

/**
 * Only the exercises with sets. Two devices can give the same position to different exercises, so
 * the id decides.
 */
function listPlannedExercises(database: SQLiteDatabase, routineId: string) {
  return database.getAllAsync<PlannedExercise>(
    `SELECT routine_exercises.id, exercises.id AS exerciseId, exercises.name,
       exercises.type, exercises.instructions, exercises.video_url AS videoUrl, exercises.notes,
       routine_exercises.rest_seconds AS restSeconds
     FROM routine_exercises
     JOIN exercises ON exercises.id = routine_exercises.exercise_id
     WHERE routine_exercises.routine_id = ? AND routine_exercises.deleted_at IS NULL
       AND EXISTS (
         SELECT 1 FROM planned_sets
         WHERE planned_sets.routine_exercise_id = routine_exercises.id
           AND planned_sets.deleted_at IS NULL
       )
     ORDER BY routine_exercises.position, routine_exercises.id`,
    [routineId],
  );
}

type ExerciseCopy = {
  exercise: PlannedExercise;
  workoutId: string;
  position: number;
  now: string;
};

async function copyExercise(
  database: SQLiteDatabase,
  { exercise, workoutId, position, now }: ExerciseCopy,
) {
  const workoutExerciseId = randomUUID();
  await database.runAsync(
    `INSERT INTO workout_exercises
       (id, workout_id, exercise_id, name, type, instructions, video_url, notes, position,
        rest_seconds, created_at, updated_at)
     VALUES ($id, $workoutId, $exerciseId, $name, $type, $instructions, $videoUrl, $notes,
       $position, $restSeconds, $now, $now)`,
    {
      $id: workoutExerciseId,
      $workoutId: workoutId,
      $exerciseId: exercise.exerciseId,
      $name: exercise.name,
      $type: exercise.type,
      $instructions: exercise.instructions,
      $videoUrl: exercise.videoUrl,
      $notes: exercise.notes,
      $position: position,
      $restSeconds: exercise.restSeconds,
      $now: now,
    },
  );
  const plannedSets = await listPlannedSets(database, exercise.id);
  const hasPlannedWeight = plannedSets.some(({ weight }) => weight !== null);
  const lastUnit = hasPlannedWeight ? null : await findLastUnit(database, exercise.exerciseId);
  for (const [index, plannedSet] of plannedSets.entries()) {
    const { reps, duration, isToFailure, weight, weightUnit } = plannedSet;
    await database.runAsync(
      `INSERT INTO workout_sets
         (id, workout_exercise_id, position, planned_reps, planned_duration_seconds, is_to_failure,
          planned_weight, planned_weight_unit, weight_unit, created_at, updated_at)
       VALUES ($id, $workoutExerciseId, $position, $reps, $duration, $isToFailure, $weight,
         $weightUnit, $weightUnit, $now, $now)`,
      {
        $id: randomUUID(),
        $workoutExerciseId: workoutExerciseId,
        $position: index + 1,
        $reps: reps,
        $duration: duration,
        $isToFailure: isToFailure,
        $weight: weight,
        $weightUnit: lastUnit ?? weightUnit,
        $now: now,
      },
    );
  }
}

function listPlannedSets(database: SQLiteDatabase, routineExerciseId: string) {
  return database.getAllAsync<PlannedSet>(
    `SELECT reps, duration_seconds AS duration, is_to_failure AS isToFailure, weight,
       weight_unit AS weightUnit
     FROM planned_sets
     WHERE routine_exercise_id = ? AND deleted_at IS NULL
     ORDER BY position, id`,
    [routineExerciseId],
  );
}

/** The unit of the last weight logged for the exercise in a finished workout, or null without one. */
async function findLastUnit(database: SQLiteDatabase, exerciseId: string) {
  const lastSet = await database.getFirstAsync<{ weightUnit: WeightUnit }>(
    `SELECT workout_sets.weight_unit AS weightUnit
     FROM workout_sets
     JOIN workout_exercises ON workout_exercises.id = workout_sets.workout_exercise_id
     JOIN workouts ON workouts.id = workout_exercises.workout_id
     WHERE workout_exercises.exercise_id = ?
       AND workout_sets.completed_at IS NOT NULL AND workout_sets.weight IS NOT NULL
       AND workouts.finished_at IS NOT NULL AND workouts.deleted_at IS NULL
     ORDER BY julianday(workouts.finished_at) DESC, workouts.id DESC,
       julianday(workout_sets.completed_at) DESC, workout_sets.position DESC
     LIMIT 1`,
    [exerciseId],
  );
  return lastSet && lastSet.weightUnit;
}
