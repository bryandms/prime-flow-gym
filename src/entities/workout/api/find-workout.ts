import type { SQLiteDatabase } from 'expo-sqlite';

import type { ExerciseType } from '@/shared/exercise-type';
import type { WeightUnit } from '@/shared/weight';

import { addExercises, type WorkoutRow } from './add-exercises';

export type WorkoutSet = {
  id: string;
  /** Null in an exercise measured in time, like `reps`. */
  plannedReps: number | null;
  /** In seconds. Null in an exercise measured in reps, like `duration`. */
  plannedDuration: number | null;
  plannedWeight: number | null;
  weightUnit: WeightUnit;
  /** Null until the set is completed. The weight can also be null then. */
  reps: number | null;
  duration: number | null;
  weight: number | null;
  completedAt: string | null;
  /** Added during the workout, on this device. */
  isExtra: boolean;
};

export type WorkoutExercise = {
  id: string;
  name: string;
  type: ExerciseType;
  sets: WorkoutSet[];
};

export type Workout = {
  id: string;
  routineName: string;
  startedAt: string;
  /** Null while the workout is in progress. */
  finishedAt: string | null;
  exercises: WorkoutExercise[];
};

/** One that is not in progress. */
export type FinishedWorkout = Workout & { finishedAt: string };

/** The rest after completing a set of that exercise. */
export type Rest = { exerciseId: string; endsAt: string };

/** Deleted ones too, so the open screen can say it. */
export type SavedWorkout = Workout & {
  deletedAt: string | null;
  /** Null without one running or ended, and always in a finished workout. */
  rest: Rest | null;
};

type SavedWorkoutRow = WorkoutRow &
  Pick<SavedWorkout, 'deletedAt'> & { restExerciseId: string | null; restEndsAt: string | null };

export async function findWorkout(database: SQLiteDatabase, id: string): Promise<SavedWorkout> {
  const row = await database.getFirstAsync<SavedWorkoutRow>(
    `SELECT id, routine_name AS routineName, started_at AS startedAt, finished_at AS finishedAt,
       deleted_at AS deletedAt, rest_exercise_id AS restExerciseId, rest_ends_at AS restEndsAt
     FROM workouts
     WHERE id = ?`,
    [id],
  );
  if (!row) throw new Error('The workout does not exist.');
  const { restExerciseId, restEndsAt, ...workoutRow } = row;
  const [workout] = await addExercises(database, [workoutRow]);
  const isResting = restExerciseId !== null && restEndsAt !== null && row.finishedAt === null;
  return {
    ...workout,
    rest: isResting ? { exerciseId: restExerciseId, endsAt: restEndsAt } : null,
  };
}
