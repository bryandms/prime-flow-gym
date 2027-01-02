import { runOnDatabase } from './node-sqlite';

/** Leaves the device as the version where the unit could not be chosen during a workout did. */
export function returnToVersionWithoutUnitChoice() {
  runOnDatabase(`
    ALTER TABLE workout_exercises DROP COLUMN chosen_unit;
    ALTER TABLE workout_sets DROP COLUMN planned_weight_unit;
    PRAGMA user_version = 20;
  `);
}

/** Leaves the device as the version that ignored the order of other devices did. */
export function returnToVersionWithoutOrder() {
  returnToVersionWithoutUnitChoice();
  runOnDatabase('PRAGMA user_version = 19');
}

/** Leaves the device as the version without techniques did. */
export function returnToVersionWithoutTechnique() {
  returnToVersionWithoutOrder();
  runOnDatabase(`
    ALTER TABLE exercises DROP COLUMN instructions;
    ALTER TABLE exercises DROP COLUMN video_url;
    ALTER TABLE exercises DROP COLUMN notes;
    ALTER TABLE workout_exercises DROP COLUMN instructions;
    ALTER TABLE workout_exercises DROP COLUMN video_url;
    ALTER TABLE workout_exercises DROP COLUMN notes;
    PRAGMA user_version = 18;
  `);
}

/** Leaves the device as the version without skipped exercises did. */
export function returnToVersionWithoutIncidents() {
  returnToVersionWithoutTechnique();
  runOnDatabase(`
    DROP TABLE workout_incidents;
    PRAGMA user_version = 17;
  `);
}

/** Leaves the device as the version without sets to failure did. */
export function returnToVersionWithoutFailure() {
  returnToVersionWithoutIncidents();
  runOnDatabase(`
    ALTER TABLE planned_sets DROP COLUMN is_to_failure;
    ALTER TABLE workout_sets DROP COLUMN is_to_failure;
    PRAGMA user_version = 16;
  `);
}

/** Leaves the device as the version without the stopwatch did. */
export function returnToVersionWithoutStopwatch() {
  returnToVersionWithoutFailure();
  runOnDatabase(`
    ALTER TABLE workouts DROP COLUMN stopwatch_set_id;
    ALTER TABLE workouts DROP COLUMN stopwatch_target_seconds;
    ALTER TABLE workouts DROP COLUMN stopwatch_weight;
    ALTER TABLE workouts DROP COLUMN stopwatch_ends_at;
    ALTER TABLE workouts DROP COLUMN stopwatch_milliseconds_left;
    PRAGMA user_version = 15;
  `);
}

/** Leaves the device as the version where every exercise was measured in reps did. */
export function returnToVersionWithoutTypes() {
  returnToVersionWithoutStopwatch();
  runOnDatabase(`
    ALTER TABLE exercises DROP COLUMN type;
    ALTER TABLE planned_sets DROP COLUMN duration_seconds;
    ALTER TABLE planned_sets ADD COLUMN required_reps INTEGER NOT NULL DEFAULT 0;
    UPDATE planned_sets SET required_reps = reps;
    ALTER TABLE planned_sets DROP COLUMN reps;
    ALTER TABLE planned_sets RENAME COLUMN required_reps TO reps;
    ALTER TABLE workout_exercises DROP COLUMN type;
    ALTER TABLE workout_sets DROP COLUMN duration_seconds;
    ALTER TABLE workout_sets DROP COLUMN planned_duration_seconds;
    ALTER TABLE workout_sets ADD COLUMN required_planned_reps INTEGER NOT NULL DEFAULT 0;
    UPDATE workout_sets SET required_planned_reps = planned_reps;
    ALTER TABLE workout_sets DROP COLUMN planned_reps;
    ALTER TABLE workout_sets RENAME COLUMN required_planned_reps TO planned_reps;
    PRAGMA user_version = 14;
  `);
}

/** Leaves the device as the version without rest times did. */
export function returnToVersionWithoutRest() {
  returnToVersionWithoutTypes();
  runOnDatabase(`
    ALTER TABLE routine_exercises DROP COLUMN rest_seconds;
    ALTER TABLE workout_exercises DROP COLUMN rest_seconds;
    ALTER TABLE workouts DROP COLUMN rest_exercise_id;
    ALTER TABLE workouts DROP COLUMN rest_ends_at;
    PRAGMA user_version = 13;
  `);
}
