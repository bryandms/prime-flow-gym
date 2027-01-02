import type { SQLiteDatabase } from 'expo-sqlite';

import type { Incident, Workout, WorkoutExercise, WorkoutSet } from './find-workout';

export type WorkoutRow = Omit<Workout, 'exercises'>;
type ExerciseRow = Omit<WorkoutExercise, 'sets' | 'incident'> & {
  workoutId: string;
  reason: Incident['reason'] | null;
  incidentNotes: string | null;
};
type SetRow = Omit<WorkoutSet, 'isToFailure' | 'isExtra'> & {
  workoutExerciseId: string;
  isToFailure: number;
  isExtra: number;
};

/** Reads the exercises and sets of all the workouts at once, so a long list stays fast. */
export async function addExercises<Row extends WorkoutRow>(
  database: SQLiteDatabase,
  workouts: Row[],
) {
  const workoutIds = JSON.stringify(workouts.map(({ id }) => id));
  const exercises = await database.getAllAsync<ExerciseRow>(
    `SELECT workout_exercises.id, name, type, instructions, video_url AS videoUrl,
       workout_exercises.notes, chosen_unit AS chosenUnit, workout_id AS workoutId, reason,
       workout_incidents.notes AS incidentNotes
     FROM workout_exercises
     LEFT JOIN workout_incidents
       ON workout_incidents.workout_exercise_id = workout_exercises.id
     WHERE workout_id IN (SELECT value FROM json_each(?))
     ORDER BY position`,
    [workoutIds],
  );
  const sets = await database.getAllAsync<SetRow>(
    `SELECT workout_sets.id, workout_exercise_id AS workoutExerciseId,
       planned_reps AS plannedReps, planned_duration_seconds AS plannedDuration,
       is_to_failure AS isToFailure, planned_weight AS plannedWeight,
       coalesce(planned_weight_unit, weight_unit) AS plannedWeightUnit, weight_unit AS weightUnit,
       reps, duration_seconds AS duration, weight, completed_at AS completedAt, is_extra AS isExtra
     FROM workout_sets
     JOIN workout_exercises ON workout_exercises.id = workout_sets.workout_exercise_id
     WHERE workout_exercises.workout_id IN (SELECT value FROM json_each(?))
     ORDER BY workout_sets.position`,
    [workoutIds],
  );

  const setsByExercise = groupBy(
    sets.map((set) => ({
      ...set,
      isToFailure: set.isToFailure === 1,
      isExtra: set.isExtra === 1,
    })),
    ({ workoutExerciseId }) => workoutExerciseId,
  );
  const exercisesByWorkout = groupBy(
    exercises.map(({ reason, incidentNotes, ...exercise }) => ({
      ...exercise,
      sets: setsByExercise.get(exercise.id) ?? [],
      incident: reason && { reason, notes: incidentNotes },
    })),
    ({ workoutId }) => workoutId,
  );
  return workouts.map((workout) => ({
    ...workout,
    exercises: exercisesByWorkout.get(workout.id) ?? [],
  }));
}

function groupBy<Item>(items: Item[], findKey: (item: Item) => string) {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = findKey(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
