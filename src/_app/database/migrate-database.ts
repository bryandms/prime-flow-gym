import type { SQLiteDatabase } from 'expo-sqlite';

const DATABASE_VERSION = 21;

export async function migrateDatabase(database: SQLiteDatabase) {
  // SQLite forgets it when the connection closes, and ignores it inside a transaction.
  await database.execAsync('PRAGMA foreign_keys = ON');

  const row = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;
  if (currentVersion >= DATABASE_VERSION) return;

  // SQLite cannot change the journal mode inside a transaction.
  await database.execAsync('PRAGMA journal_mode = WAL');

  // The tables and the version are saved together, so an interrupted launch can start over.
  await database.withTransactionAsync(async () => {
    if (currentVersion < 1) await createRoutines(database);
    if (currentVersion < 2) await addBackupMark(database);
    if (currentVersion < 3) await createRecoveries(database);
    if (currentVersion < 4) {
      await replaceBackupMarkWithOutbox(database);
      await addAvailability(database);
      await addDeletionDate(database);
    }
    if (currentVersion < 5) await createExercises(database);
    if (currentVersion < 6) await acceptAnyTableInOutbox(database);
    if (currentVersion < 7) await addExerciseDeletionDates(database);
    if (currentVersion < 8) await addDownloadCursor(database);
    if (currentVersion < 9) {
      await moveWeightUnitToSets(database);
      await queueSetsOfPendingExercises(database);
    }
    if (currentVersion < 10) await createWorkouts(database);
    if (currentVersion < 11) await queueFinishedWorkouts(database);
    if (currentVersion < 12) {
      await addWorkoutChangeDates(database);
      await restartDownloads(database);
    }
    if (currentVersion < 13) await addExtraSetMark(database);
    if (currentVersion < 14) {
      await addRestTime(database);
      await restartDownloads(database);
    }
    if (currentVersion < 15) await addExerciseTypes(database);
    if (currentVersion < 16) await addStopwatch(database);
    if (currentVersion < 17) await addFailureMark(database);
    if (currentVersion < 18) {
      await createWorkoutIncidents(database);
      await restartDownloads(database);
    }
    if (currentVersion < 19) {
      await addTechnique(database);
      await restartDownloads(database);
    }
    if (currentVersion < 20) await restartDownloads(database);
    if (currentVersion < 21) await addUnitChoice(database);
    await database.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
  });
}

function createRoutines(database: SQLiteDatabase) {
  return database.execAsync(`
    CREATE TABLE routines (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
}

function addBackupMark(database: SQLiteDatabase) {
  return database.execAsync(
    'ALTER TABLE routines ADD COLUMN is_backed_up INTEGER NOT NULL DEFAULT 0',
  );
}

function createRecoveries(database: SQLiteDatabase) {
  return database.execAsync('CREATE TABLE recoveries (completed_at TEXT NOT NULL)');
}

function replaceBackupMarkWithOutbox(database: SQLiteDatabase) {
  return database.execAsync(`
    CREATE TABLE outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      routine_id TEXT NOT NULL
    );
    INSERT INTO outbox (routine_id)
      SELECT id FROM routines WHERE is_backed_up = 0 ORDER BY created_at;
    ALTER TABLE routines DROP COLUMN is_backed_up;
  `);
}

function addAvailability(database: SQLiteDatabase) {
  return database.execAsync(
    'ALTER TABLE routines ADD COLUMN is_available INTEGER NOT NULL DEFAULT 1',
  );
}

function addDeletionDate(database: SQLiteDatabase) {
  return database.execAsync('ALTER TABLE routines ADD COLUMN deleted_at TEXT');
}

function createExercises(database: SQLiteDatabase) {
  return database.execAsync(`
    CREATE TABLE exercises (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE routine_exercises (
      id TEXT PRIMARY KEY NOT NULL,
      routine_id TEXT NOT NULL REFERENCES routines (id),
      exercise_id TEXT NOT NULL REFERENCES exercises (id),
      position INTEGER NOT NULL,
      weight_unit TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX routine_exercises_by_routine ON routine_exercises (routine_id, position);
    CREATE TABLE planned_sets (
      id TEXT PRIMARY KEY NOT NULL,
      routine_exercise_id TEXT NOT NULL REFERENCES routine_exercises (id),
      position INTEGER NOT NULL,
      reps INTEGER NOT NULL,
      weight REAL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX planned_sets_by_exercise ON planned_sets (routine_exercise_id, position);
  `);
}

// The entries saved before this version belong to routines, and exercises were not backed up.
function acceptAnyTableInOutbox(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE outbox RENAME COLUMN routine_id TO row_id;
    ALTER TABLE outbox ADD COLUMN table_name TEXT NOT NULL DEFAULT 'routines';
    INSERT INTO outbox (table_name, row_id)
      SELECT 'exercises', id FROM exercises ORDER BY created_at;
    INSERT INTO outbox (table_name, row_id)
      SELECT 'routine_exercises', id FROM routine_exercises ORDER BY created_at, position;
    INSERT INTO outbox (table_name, row_id)
      SELECT 'planned_sets', id FROM planned_sets ORDER BY created_at, position;
  `);
}

function addExerciseDeletionDates(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE routine_exercises ADD COLUMN deleted_at TEXT;
    ALTER TABLE planned_sets ADD COLUMN deleted_at TEXT;
  `);
}

// Devices from before this version start from 0, so they download everything once more.
function addDownloadCursor(database: SQLiteDatabase) {
  return database.execAsync(
    'ALTER TABLE recoveries ADD COLUMN last_server_seq INTEGER NOT NULL DEFAULT 0',
  );
}

// Devices start again from 0, so they download the unit that the server gave to each set.
function moveWeightUnitToSets(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE planned_sets ADD COLUMN weight_unit TEXT NOT NULL DEFAULT 'kg';
    UPDATE planned_sets SET weight_unit = (
      SELECT routine_exercises.weight_unit
      FROM routine_exercises
      WHERE routine_exercises.id = planned_sets.routine_exercise_id
    );
    ALTER TABLE routine_exercises DROP COLUMN weight_unit;
    UPDATE recoveries SET last_server_seq = 0;
  `);
}

// A unit change that was not uploaded yet now belongs to the sets. Their date is the one of the
// change, and always later than before, so they replace the version that has the previous unit.
function queueSetsOfPendingExercises(database: SQLiteDatabase) {
  return database.execAsync(`
    CREATE TEMP TABLE sets_to_upload AS
      SELECT planned_sets.id, routine_exercises.updated_at AS changed_at
      FROM planned_sets
      JOIN routine_exercises ON routine_exercises.id = planned_sets.routine_exercise_id
      WHERE planned_sets.deleted_at IS NULL AND routine_exercises.deleted_at IS NULL
        AND routine_exercises.id IN (
          SELECT row_id FROM outbox WHERE table_name = 'routine_exercises'
        );
    UPDATE planned_sets
      SET updated_at = max(
        strftime('%Y-%m-%dT%H:%M:%fZ', sets_to_upload.changed_at),
        strftime('%Y-%m-%dT%H:%M:%fZ', planned_sets.updated_at, '+0.001 seconds')
      )
      FROM sets_to_upload
      WHERE sets_to_upload.id = planned_sets.id;
    INSERT INTO outbox (table_name, row_id) SELECT 'planned_sets', id FROM sets_to_upload;
    DROP TABLE sets_to_upload;
  `);
}

// Names and planned values are copies, so changes to the routine never reach them.
function createWorkouts(database: SQLiteDatabase) {
  return database.execAsync(`
    CREATE TABLE workouts (
      id TEXT PRIMARY KEY NOT NULL,
      routine_id TEXT NOT NULL REFERENCES routines (id),
      routine_name TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX one_workout_in_progress
      ON workouts (finished_at IS NULL) WHERE finished_at IS NULL;
    CREATE TABLE workout_exercises (
      id TEXT PRIMARY KEY NOT NULL,
      workout_id TEXT NOT NULL REFERENCES workouts (id),
      exercise_id TEXT NOT NULL REFERENCES exercises (id),
      name TEXT NOT NULL,
      position INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX workout_exercises_by_workout ON workout_exercises (workout_id, position);
    CREATE TABLE workout_sets (
      id TEXT PRIMARY KEY NOT NULL,
      workout_exercise_id TEXT NOT NULL REFERENCES workout_exercises (id),
      position INTEGER NOT NULL,
      planned_reps INTEGER NOT NULL,
      planned_weight REAL,
      weight_unit TEXT NOT NULL,
      reps INTEGER,
      weight REAL,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX workout_sets_by_exercise ON workout_sets (workout_exercise_id, position);
  `);
}

// One in progress is queued when it finishes.
function queueFinishedWorkouts(database: SQLiteDatabase) {
  return database.execAsync(`
    INSERT INTO outbox (table_name, row_id)
      SELECT 'workouts', id FROM workouts
      WHERE finished_at IS NOT NULL
      ORDER BY finished_at;
    INSERT INTO outbox (table_name, row_id)
      SELECT 'workout_exercises', workout_exercises.id
      FROM workout_exercises
      JOIN workouts ON workouts.id = workout_exercises.workout_id
      WHERE workouts.finished_at IS NOT NULL
      ORDER BY workouts.finished_at, workout_exercises.position;
    INSERT INTO outbox (table_name, row_id)
      SELECT 'workout_sets', workout_sets.id
      FROM workout_sets
      JOIN workout_exercises ON workout_exercises.id = workout_sets.workout_exercise_id
      JOIN workouts ON workouts.id = workout_exercises.workout_id
      WHERE workouts.finished_at IS NOT NULL
      ORDER BY workouts.finished_at, workout_exercises.position, workout_sets.position;
  `);
}

// The previous versions did not ask for workouts, for their deletions, for rest times, for incidents or
// for techniques, and ignored the changes of order, so their cursor can be after some they never saved.
function restartDownloads(database: SQLiteDatabase) {
  return database.execAsync('UPDATE recoveries SET last_server_seq = 0');
}

function addWorkoutChangeDates(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE workouts ADD COLUMN deleted_at TEXT;
    ALTER TABLE workout_sets ADD COLUMN corrected_at TEXT;
  `);
}

// Only for a workout in progress, where an extra set can be removed. It is not synced.
function addExtraSetMark(database: SQLiteDatabase) {
  return database.execAsync(
    'ALTER TABLE workout_sets ADD COLUMN is_extra INTEGER NOT NULL DEFAULT 0',
  );
}

// Null means without rest. The rest of a workout is not synced: `rest_exercise_id` is the exercise that
// rests, without a reference because discarding a workout deletes its exercises first.
function addRestTime(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE routine_exercises ADD COLUMN rest_seconds INTEGER;
    ALTER TABLE workout_exercises ADD COLUMN rest_seconds INTEGER;
    ALTER TABLE workouts ADD COLUMN rest_exercise_id TEXT;
    ALTER TABLE workouts ADD COLUMN rest_ends_at TEXT;
  `);
}

// A set has reps or a duration, depending on the type of its exercise. SQLite cannot make a column
// optional, so another one takes its place.
function addExerciseTypes(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE exercises ADD COLUMN type TEXT NOT NULL DEFAULT 'reps';
    ALTER TABLE planned_sets ADD COLUMN duration_seconds INTEGER;
    ALTER TABLE planned_sets ADD COLUMN optional_reps INTEGER;
    UPDATE planned_sets SET optional_reps = reps;
    ALTER TABLE planned_sets DROP COLUMN reps;
    ALTER TABLE planned_sets RENAME COLUMN optional_reps TO reps;
    ALTER TABLE workout_exercises ADD COLUMN type TEXT NOT NULL DEFAULT 'reps';
    ALTER TABLE workout_sets ADD COLUMN duration_seconds INTEGER;
    ALTER TABLE workout_sets ADD COLUMN planned_duration_seconds INTEGER;
    ALTER TABLE workout_sets ADD COLUMN optional_planned_reps INTEGER;
    UPDATE workout_sets SET optional_planned_reps = planned_reps;
    ALTER TABLE workout_sets DROP COLUMN planned_reps;
    ALTER TABLE workout_sets RENAME COLUMN optional_planned_reps TO planned_reps;
  `);
}

// Not synced, like the rest. Without a reference to the set for the same reason. The end is null while
// it is paused, and the time left is null while it runs.
function addStopwatch(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE workouts ADD COLUMN stopwatch_set_id TEXT;
    ALTER TABLE workouts ADD COLUMN stopwatch_target_seconds INTEGER;
    ALTER TABLE workouts ADD COLUMN stopwatch_weight REAL;
    ALTER TABLE workouts ADD COLUMN stopwatch_ends_at TEXT;
    ALTER TABLE workouts ADD COLUMN stopwatch_milliseconds_left INTEGER;
  `);
}

// A set to failure has no reps or duration planned. Its result has them.
function addFailureMark(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE planned_sets ADD COLUMN is_to_failure INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE workout_sets ADD COLUMN is_to_failure INTEGER NOT NULL DEFAULT 0;
  `);
}

// Each exercise has one at most, with the id of its workout exercise. Two devices can skip the same one,
// and with different ids neither could save the row of the other.
function createWorkoutIncidents(database: SQLiteDatabase) {
  return database.execAsync(`
    CREATE TABLE workout_incidents (
      id TEXT PRIMARY KEY NOT NULL,
      workout_exercise_id TEXT NOT NULL UNIQUE REFERENCES workout_exercises (id),
      reason TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
}

// The workout has a copy, only on the phone, like the rest time.
function addTechnique(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE exercises ADD COLUMN instructions TEXT;
    ALTER TABLE exercises ADD COLUMN video_url TEXT;
    ALTER TABLE exercises ADD COLUMN notes TEXT;
    ALTER TABLE workout_exercises ADD COLUMN instructions TEXT;
    ALTER TABLE workout_exercises ADD COLUMN video_url TEXT;
    ALTER TABLE workout_exercises ADD COLUMN notes TEXT;
  `);
}

// Only for a workout in progress, and not synced. `chosen_unit` is the one of the pending sets, or null
// until the user chooses it: until then, each set keeps its own. `weight_unit` is the unit of the result
// once a set is done, so the one of its plan is kept apart. A downloaded set has none.
function addUnitChoice(database: SQLiteDatabase) {
  return database.execAsync(`
    ALTER TABLE workout_exercises ADD COLUMN chosen_unit TEXT;
    ALTER TABLE workout_sets ADD COLUMN planned_weight_unit TEXT;
    UPDATE workout_sets SET planned_weight_unit = weight_unit;
  `);
}
