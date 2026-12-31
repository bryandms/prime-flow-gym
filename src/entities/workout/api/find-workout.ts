import type { SQLiteDatabase } from 'expo-sqlite';

import type { WeightUnit } from '@/shared/weight';

import { addExercises, type WorkoutRow } from './add-exercises';

export type WorkoutSet = {
  id: string;
  plannedReps: number;
  plannedWeight: number | null;
  weightUnit: WeightUnit;
  /** Null until the set is completed. The weight can also be null then. */
  reps: number | null;
  weight: number | null;
  completedAt: string | null;
  /** Added during the workout, on this device. */
  isExtra: boolean;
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

/** One that is not in progress. */
export type FinishedWorkout = Workout & { finishedAt: string };

/** Deleted ones too, so the open screen can say it. */
export type SavedWorkout = Workout & { deletedAt: string | null };

export async function findWorkout(database: SQLiteDatabase, id: string): Promise<SavedWorkout> {
  const row = await database.getFirstAsync<WorkoutRow & Pick<SavedWorkout, 'deletedAt'>>(
    `SELECT id, routine_name AS routineName, started_at AS startedAt, finished_at AS finishedAt,
       deleted_at AS deletedAt
     FROM workouts
     WHERE id = ?`,
    [id],
  );
  if (!row) throw new Error('The workout does not exist.');
  const [workout] = await addExercises(database, [row]);
  return workout;
}
