import type { SQLiteDatabase } from 'expo-sqlite';

import type { ExerciseType } from '@/shared/exercise-type';
import type { WeightUnit } from '@/shared/weight';

import type { IncidentReason } from '../model/incident';
import { addExercises, type WorkoutRow } from './add-exercises';
import {
  STOPWATCH_COLUMNS,
  toStopwatch,
  type ShownStopwatch,
  type StopwatchRow,
} from './stopwatch';

export type WorkoutSet = {
  id: string;
  /** Null in an exercise measured in time, like `reps`, and in a set to failure. */
  plannedReps: number | null;
  /** In seconds. Null in an exercise measured in reps, like `duration`, and in a set to failure. */
  plannedDuration: number | null;
  isToFailure: boolean;
  plannedWeight: number | null;
  plannedWeightUnit: WeightUnit;
  /** The one of `weight`. Until the set is completed, the same as the planned one. */
  weightUnit: WeightUnit;
  /** Null until the set is completed. The weight can also be null then. */
  reps: number | null;
  duration: number | null;
  weight: number | null;
  completedAt: string | null;
  /** Added during the workout, on this device. */
  isExtra: boolean;
};

/** Why an exercise was skipped. */
export type Incident = { reason: IncidentReason; notes: string | null };

export type WorkoutExercise = {
  id: string;
  name: string;
  type: ExerciseType;
  /** How to do it, copied when starting on this device. Null without it, like the next two. */
  instructions: string | null;
  videoUrl: string | null;
  notes: string | null;
  /** The one of its pending sets, on this device. Null until the user chooses it. */
  chosenUnit: WeightUnit | null;
  sets: WorkoutSet[];
  /** Null unless the exercise was skipped. It can have completed sets too. */
  incident: Incident | null;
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
  /** Null without one, and always in a finished workout. */
  stopwatch: ShownStopwatch | null;
};

type SavedWorkoutRow = WorkoutRow &
  StopwatchRow &
  Pick<SavedWorkout, 'deletedAt'> & { restExerciseId: string | null; restEndsAt: string | null };

export async function findWorkout(database: SQLiteDatabase, id: string): Promise<SavedWorkout> {
  const row = await database.getFirstAsync<SavedWorkoutRow>(
    `SELECT id, routine_name AS routineName, started_at AS startedAt, finished_at AS finishedAt,
       deleted_at AS deletedAt, rest_exercise_id AS restExerciseId, rest_ends_at AS restEndsAt,
       ${STOPWATCH_COLUMNS}
     FROM workouts
     WHERE id = ?`,
    [id],
  );
  if (!row) throw new Error('The workout does not exist.');
  const [workout] = await addExercises(database, [
    {
      id: row.id,
      routineName: row.routineName,
      startedAt: row.startedAt,
      finishedAt: row.finishedAt,
    },
  ]);
  const { restExerciseId, restEndsAt } = row;
  const stopwatch = row.finishedAt === null ? toStopwatch(row) : null;
  const isResting = restExerciseId !== null && restEndsAt !== null && row.finishedAt === null;
  return {
    ...workout,
    deletedAt: row.deletedAt,
    rest: isResting ? { exerciseId: restExerciseId, endsAt: restEndsAt } : null,
    stopwatch: stopwatch && { ...stopwatch, isToFailure: isSetToFailure(workout, stopwatch.setId) },
  };
}

function isSetToFailure({ exercises }: Workout, setId: string) {
  return exercises.some(({ sets }) => sets.some((set) => set.id === setId && set.isToFailure));
}
