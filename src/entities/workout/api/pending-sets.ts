/** Selects the sets of `workouts.id` that are not done, for a query on that table. */
export const PENDING_SETS = `
  SELECT 1 FROM workout_sets AS pending_sets
  JOIN workout_exercises ON workout_exercises.id = pending_sets.workout_exercise_id
  WHERE workout_exercises.workout_id = workouts.id AND pending_sets.completed_at IS NULL`;
