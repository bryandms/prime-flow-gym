import type { SQLiteDatabase } from 'expo-sqlite';

import type { WeightUnit } from '@/shared/weight';

export type WorkoutSet = {
  id: string;
  plannedReps: number;
  plannedWeight: number | null;
  weightUnit: WeightUnit;
  /** Null until the set is completed. The weight can also be null then. */
  reps: number | null;
  weight: number | null;
  completedAt: string | null;
};

export type WorkoutExercise = { id: string; name: string; sets: WorkoutSet[] };

export type Workout = {
  id: string;
  routineName: string;
  startedAt: string;
  /** Null while the workout is in progress. */
  finishedAt: string | null;
  exercises: WorkoutExercise[];
};

type WorkoutRow = Omit<Workout, 'exercises'>;
type ExerciseRow = Omit<WorkoutExercise, 'sets'>;
type SetRow = WorkoutSet & { workoutExerciseId: string };

export async function findWorkout(database: SQLiteDatabase, id: string): Promise<Workout> {
  const workout = await database.getFirstAsync<WorkoutRow>(
    `SELECT id, routine_name AS routineName, started_at AS startedAt, finished_at AS finishedAt
     FROM workouts
     WHERE id = ?`,
    [id],
  );
  if (!workout) throw new Error('The workout does not exist.');
  return { ...workout, exercises: await listExercises(database, id) };
}

async function listExercises(database: SQLiteDatabase, workoutId: string) {
  const exercises = await database.getAllAsync<ExerciseRow>(
    'SELECT id, name FROM workout_exercises WHERE workout_id = ? ORDER BY position',
    [workoutId],
  );
  const sets = await database.getAllAsync<SetRow>(
    `SELECT workout_sets.id, workout_exercise_id AS workoutExerciseId,
       planned_reps AS plannedReps, planned_weight AS plannedWeight, weight_unit AS weightUnit,
       reps, weight, completed_at AS completedAt
     FROM workout_sets
     JOIN workout_exercises ON workout_exercises.id = workout_sets.workout_exercise_id
     WHERE workout_exercises.workout_id = ?
     ORDER BY workout_sets.position`,
    [workoutId],
  );
  return exercises.map((exercise) => ({
    ...exercise,
    sets: sets.filter(({ workoutExerciseId }) => workoutExerciseId === exercise.id),
  }));
}
