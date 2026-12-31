import { runOnDatabase } from './node-sqlite';

/** Leaves the device as the version without rest times did. */
export function returnToVersionWithoutRest() {
  runOnDatabase(`
    ALTER TABLE routine_exercises DROP COLUMN rest_seconds;
    ALTER TABLE workout_exercises DROP COLUMN rest_seconds;
    ALTER TABLE workouts DROP COLUMN rest_exercise_id;
    ALTER TABLE workouts DROP COLUMN rest_ends_at;
    PRAGMA user_version = 13;
  `);
}
