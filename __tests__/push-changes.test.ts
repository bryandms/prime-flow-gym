import {
  runAsUser,
  runSql,
  startPostgres,
  startPostgresBefore,
  stopPostgres,
  users,
} from '../test-support/local-postgres';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const dates = {
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};
const routine = {
  id: '00000000-0000-4000-8000-00000000000a',
  name: 'Rutina A',
  is_available: true,
  deleted_at: null,
  ...dates,
};
const exercise = {
  id: '00000000-0000-4000-8000-00000000000b',
  name: 'Press de banca',
  type: 'reps',
  instructions: null,
  video_url: null,
  notes: null,
  ...dates,
};
const technique = {
  instructions: 'Baja la barra al pecho con control.',
  video_url: 'https://youtu.be/press-de-banca',
  notes: 'Banco en la posición 3',
};
const routineExercise = {
  id: '00000000-0000-4000-8000-00000000000c',
  routine_id: routine.id,
  exercise_id: exercise.id,
  position: 1,
  rest_seconds: null,
  deleted_at: null,
  ...dates,
};
const { rest_seconds: _restSeconds, ...routineExerciseWithoutRest } = routineExercise;
const firstSet = {
  id: '00000000-0000-4000-8000-00000000000d',
  routine_exercise_id: routineExercise.id,
  position: 1,
  reps: 12,
  duration_seconds: null,
  weight: 22.5,
  weight_unit: 'lb',
  is_to_failure: false,
  deleted_at: null,
  ...dates,
};
const secondSet = {
  ...firstSet,
  id: '00000000-0000-4000-8000-00000000000e',
  position: 2,
  reps: 10,
  weight: null,
};

const changes = {
  routines: [routine],
  exercises: [exercise],
  routine_exercises: [routineExercise],
  planned_sets: [firstSet, secondSet],
};

const workout = {
  id: '00000000-0000-4000-8000-000000000021',
  routine_id: routine.id,
  routine_name: 'Rutina A',
  started_at: '2026-01-01T10:00:00.000Z',
  finished_at: '2026-01-01T10:48:20.120Z',
  deleted_at: null,
  ...dates,
};
const workoutExercise = {
  id: '00000000-0000-4000-8000-000000000022',
  workout_id: workout.id,
  exercise_id: exercise.id,
  name: 'Press de banca',
  type: 'reps',
  position: 1,
  ...dates,
};
const completedSet = {
  id: '00000000-0000-4000-8000-000000000023',
  workout_exercise_id: workoutExercise.id,
  position: 1,
  planned_reps: 12,
  planned_duration_seconds: null,
  planned_weight: 22.5,
  weight_unit: 'lb',
  is_to_failure: false,
  reps: 11,
  duration_seconds: null,
  weight: 25,
  completed_at: '2026-01-01T10:05:00.000Z',
  corrected_at: null,
  ...dates,
};
const pendingSet = {
  ...completedSet,
  id: '00000000-0000-4000-8000-000000000024',
  position: 2,
  planned_reps: 10,
  planned_weight: null,
  reps: null,
  weight: null,
  completed_at: null,
};

const incident = {
  id: workoutExercise.id,
  workout_exercise_id: workoutExercise.id,
  reason: 'out_of_service',
  notes: 'Vuelve el lunes',
  ...dates,
};

const changesWithWorkout = {
  ...changes,
  workouts: [workout],
  workout_exercises: [workoutExercise],
  workout_sets: [completedSet, pendingSet],
};

const timedExercise = { ...exercise, name: 'Plancha', type: 'time' };
const cardioExercise = {
  ...exercise,
  id: '00000000-0000-4000-8000-000000000051',
  name: 'Caminadora',
  type: 'cardio',
};
const timedSet = { ...firstSet, reps: null, duration_seconds: 60 };
const timedWorkoutExercise = { ...workoutExercise, name: 'Plancha', type: 'time' };
const loggedTime = {
  ...completedSet,
  planned_reps: null,
  planned_duration_seconds: 60,
  reps: null,
  duration_seconds: 52,
};
const pendingTime = { ...pendingSet, planned_reps: null, planned_duration_seconds: 45 };

const timedChanges = {
  routines: [routine],
  exercises: [timedExercise, cardioExercise],
  routine_exercises: [routineExercise],
  planned_sets: [timedSet],
  workouts: [workout],
  workout_exercises: [timedWorkoutExercise],
  workout_sets: [loggedTime, pendingTime],
};

const setToFailure = { ...firstSet, reps: null, is_to_failure: true };
const loggedToFailure = { ...completedSet, planned_reps: null, reps: 9, is_to_failure: true };
const pendingToFailure = { ...pendingSet, planned_reps: null, is_to_failure: true };

const changesWithIncident = { ...changesWithWorkout, workout_incidents: [incident] };

/** What the apps from before each set had its own unit upload. */
const changesWithUnitPerExercise = {
  ...changes,
  routine_exercises: [{ ...routineExercise, weight_unit: 'lb' }],
};

const noChanges = {
  routines: [],
  exercises: [],
  routine_exercises: [],
  planned_sets: [],
  workouts: [],
  workout_exercises: [],
  workout_sets: [],
  workout_incidents: [],
};

/** Postgres writes the dates of the rows above in another way. */
const serverDates = {
  created_at: '2026-01-01T00:00:00+00:00',
  updated_at: '2026-01-01T00:00:00+00:00',
};

type Changes = { [Table in keyof typeof changesWithIncident]?: object[] };

beforeAll(startPostgres, 60_000);
afterAll(stopPostgres);
beforeEach(() => runSql('TRUNCATE gym.routines, gym.exercises, gym.limited_dates CASCADE'));

it('saves routines and exercises in one batch, applied only once', async () => {
  await pushChanges(users.owner, changes);
  await pushChanges(users.owner, changes);

  expect(await runSql('SELECT id, name FROM gym.routines')).toEqual([
    { id: routine.id, name: 'Rutina A' },
  ]);
  expect(await runSql('SELECT id, name FROM gym.exercises')).toEqual([
    { id: exercise.id, name: 'Press de banca' },
  ]);
  expect(
    await runSql('SELECT id, routine_id, exercise_id, position FROM gym.routine_exercises'),
  ).toEqual([
    {
      id: routineExercise.id,
      routine_id: routine.id,
      exercise_id: exercise.id,
      position: 1,
    },
  ]);
  expect(
    await runSql(
      `SELECT id, routine_exercise_id, position, reps, weight::float, weight_unit
       FROM gym.planned_sets ORDER BY position`,
    ),
  ).toEqual([
    {
      id: firstSet.id,
      routine_exercise_id: routineExercise.id,
      position: 1,
      reps: 12,
      weight: 22.5,
      weight_unit: 'lb',
    },
    {
      id: secondSet.id,
      routine_exercise_id: routineExercise.id,
      position: 2,
      reps: 10,
      weight: null,
      weight_unit: 'lb',
    },
  ]);
});

it('saves nothing when part of the batch is invalid', async () => {
  const orphanSet = { ...secondSet, routine_exercise_id: '00000000-0000-4000-8000-0000000000ff' };

  await expect(
    pushChanges(users.owner, { ...changes, planned_sets: [firstSet, orphanSet] }),
  ).rejects.toThrow('foreign key');

  expect(
    await runSql(`
      SELECT (SELECT count(*) FROM gym.routines)::int AS routines,
        (SELECT count(*) FROM gym.exercises)::int AS exercises,
        (SELECT count(*) FROM gym.routine_exercises)::int AS routine_exercises,
        (SELECT count(*) FROM gym.planned_sets)::int AS planned_sets
    `),
  ).toEqual([{ routines: 0, exercises: 0, routine_exercises: 0, planned_sets: 0 }]);
});

it('returns every row of the user, beyond 1_000', async () => {
  const manySets = Array.from({ length: 1_001 }, (_, index) => ({
    ...firstSet,
    id: `00000000-0000-4000-8000-1${String(index).padStart(11, '0')}`,
    position: index + 1,
  }));
  const deletedRoutine = {
    ...routine,
    id: '00000000-0000-4000-8000-00000000000f',
    name: 'Rutina B',
    is_available: false,
    deleted_at: '2026-01-01T00:00:00.000Z',
  };
  await pushChanges(users.owner, {
    ...changes,
    routines: [routine, deletedRoutine],
    planned_sets: manySets,
  });

  const replies = await runAsUser(users.owner, 'SELECT gym.pull_changes_v10(0) AS reply');

  // One value in one row, which the row limit of Supabase cannot cut.
  expect(replies).toHaveLength(1);
  const { reply } = replies[0] as { reply: typeof changes };
  expect(reply).toEqual({
    ...noChanges,
    cursor: expect.any(Number),
    routines: expect.any(Array),
    exercises: [{ ...exercise, ...serverDates }],
    routine_exercises: [{ ...routineExercise, ...serverDates }],
    planned_sets: expect.any(Array),
  });
  expect(reply.routines).toHaveLength(2);
  expect(reply.routines).toEqual(
    expect.arrayContaining([
      { ...routine, ...serverDates },
      { ...deletedRoutine, ...serverDates, deleted_at: '2026-01-01T00:00:00+00:00' },
    ]),
  );
  expect(reply.planned_sets).toHaveLength(1_001);
  expect(new Set(reply.planned_sets.map(({ id }) => id)).size).toBe(1_001);
  expect(reply.planned_sets).toContainEqual({ ...firstSet, ...serverDates, id: manySets[0].id });
});

it('does not let a user read the exercises of another or add to their routines', async () => {
  await pushChanges(users.owner, changes);
  const strangerExercise = {
    ...exercise,
    id: '10000000-0000-4000-8000-00000000000b',
    name: 'Fondos',
  };
  const intrusion = {
    ...routineExercise,
    id: '10000000-0000-4000-8000-00000000000c',
    exercise_id: strangerExercise.id,
  };
  const strangerRoutine = { ...routine, id: '10000000-0000-4000-8000-00000000000a' };
  const borrowedExercise = { ...routineExercise, id: intrusion.id, routine_id: strangerRoutine.id };
  const strangerSet = { ...firstSet, id: '10000000-0000-4000-8000-00000000000d' };

  expect(await pullChanges(users.stranger, 0)).toEqual({ ...noChanges, cursor: 0 });
  await expect(
    pushChanges(users.stranger, {
      ...noChanges,
      exercises: [strangerExercise],
      routine_exercises: [intrusion],
    }),
  ).rejects.toThrow('foreign key');
  await expect(
    pushChanges(users.stranger, {
      ...noChanges,
      routines: [strangerRoutine],
      routine_exercises: [borrowedExercise],
    }),
  ).rejects.toThrow('foreign key');
  await expect(
    pushChanges(users.stranger, { ...noChanges, planned_sets: [strangerSet] }),
  ).rejects.toThrow('foreign key');
  const rowsForOwner = {
    exercises: strangerExercise,
    routine_exercises: { ...intrusion, exercise_id: exercise.id },
    planned_sets: strangerSet,
  };
  for (const [table, row] of Object.entries(rowsForOwner)) {
    expect(await runAsUser(users.stranger, `SELECT id FROM gym.${table}`)).toEqual([]);
    await expect(
      runAsUser(
        users.stranger,
        `INSERT INTO gym.${table}
         SELECT (jsonb_populate_record(null::gym.${table}, $1)).*`,
        [JSON.stringify({ ...row, user_id: users.owner })],
      ),
    ).rejects.toThrow('row-level security');
  }

  expect(await runSql('SELECT id FROM gym.exercises')).toEqual([{ id: exercise.id }]);
  expect(await runSql('SELECT id FROM gym.routine_exercises')).toEqual([
    { id: routineExercise.id },
  ]);
  expect(await runSql('SELECT id FROM gym.planned_sets ORDER BY position')).toEqual([
    { id: firstSet.id },
    { id: secondSet.id },
  ]);
});

it('keeps the newest version of a set', async () => {
  await pushChanges(users.owner, changes);

  await pushChanges(users.owner, {
    ...changes,
    planned_sets: [
      { ...firstSet, reps: 8, weight: null, position: 2, updated_at: '2026-01-03T00:00:00.000Z' },
      { ...secondSet, reps: 6, updated_at: '2025-12-31T00:00:00.000Z' },
    ],
  });
  await pushChanges(users.owner, {
    ...changes,
    planned_sets: [{ ...firstSet, reps: 5, updated_at: '2026-01-02T00:00:00.000Z' }],
  });

  expect(
    await runSql('SELECT id, position, reps, weight::float FROM gym.planned_sets ORDER BY id'),
  ).toEqual([
    { id: firstSet.id, position: 2, reps: 8, weight: null },
    { id: secondSet.id, position: 2, reps: 10, weight: null },
  ]);
});

it('keeps the weight and unit of the newest version of a set', async () => {
  await pushChanges(users.owner, changes);

  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [
      { ...firstSet, weight: 25, weight_unit: 'kg', updated_at: '2026-01-03T00:00:00.000Z' },
      { ...secondSet, weight: 30, weight_unit: 'kg', updated_at: '2025-12-31T00:00:00.000Z' },
    ],
  });
  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [{ ...firstSet, weight: 45, updated_at: '2026-01-02T00:00:00.000Z' }],
  });

  const { planned_sets: savedSets } = await pullChanges(users.owner, 0);
  expect(savedSets).toHaveLength(2);
  expect(savedSets).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: firstSet.id, weight: 25, weight_unit: 'kg' }),
      expect.objectContaining({ id: secondSet.id, weight: null, weight_unit: 'lb' }),
    ]),
  );
});

it('keeps a removed exercise deleted when a newer edit arrives', async () => {
  const deletedAt = '2026-01-02T00:00:00.000Z';
  await pushChanges(users.owner, changes);

  // Its date is older than the one of the saved row: a deletion does not depend on it.
  await pushChanges(users.owner, {
    ...changes,
    routine_exercises: [
      { ...routineExercise, updated_at: '2025-12-31T00:00:00.000Z', deleted_at: deletedAt },
    ],
    planned_sets: [{ ...firstSet, updated_at: '2025-12-31T00:00:00.000Z', deleted_at: deletedAt }],
  });
  const newerDate = '2026-01-03T00:00:00.000Z';
  await pushChanges(users.owner, {
    ...changes,
    routine_exercises: [{ ...routineExercise, updated_at: newerDate }],
    planned_sets: [{ ...firstSet, reps: 5, weight_unit: 'kg', updated_at: newerDate }],
  });

  expect(await runSql('SELECT deleted_at FROM gym.routine_exercises')).toEqual([
    { deleted_at: new Date(deletedAt) },
  ]);
  expect(
    await runSql('SELECT reps, weight_unit, deleted_at FROM gym.planned_sets ORDER BY position'),
  ).toEqual([
    { reps: 12, weight_unit: 'lb', deleted_at: new Date(deletedAt) },
    { reps: 10, weight_unit: 'lb', deleted_at: null },
  ]);
});

it('limits future dates of exercises and sets', async () => {
  const futureDate = '2100-01-01T00:00:00.000Z';
  const futureDates = { updated_at: futureDate, deleted_at: futureDate };
  await pushChanges(users.owner, {
    ...changes,
    routine_exercises: [{ ...routineExercise, updated_at: futureDate }],
    planned_sets: [
      { ...firstSet, updated_at: futureDate },
      { ...secondSet, updated_at: futureDate },
    ],
  });
  const areDatesLimited = `
    SELECT 'exercise' AS row, updated_at <= now() AS updated, deleted_at <= now() AS deleted
    FROM gym.routine_exercises
    UNION ALL
    SELECT 'set ' || position, updated_at <= now(), deleted_at <= now() FROM gym.planned_sets
    ORDER BY 1`;
  expect(await runSql(areDatesLimited)).toEqual([
    { row: 'exercise', updated: true, deleted: null },
    { row: 'set 1', updated: true, deleted: null },
    { row: 'set 2', updated: true, deleted: null },
  ]);

  await pushChanges(users.owner, {
    ...changes,
    routine_exercises: [{ ...routineExercise, ...futureDates }],
    planned_sets: [{ ...firstSet, ...futureDates }],
  });
  expect(await runSql(areDatesLimited)).toEqual([
    { row: 'exercise', updated: true, deleted: true },
    { row: 'set 1', updated: true, deleted: true },
    { row: 'set 2', updated: true, deleted: null },
  ]);
});

it('does not let a user change or remove the exercises of another', async () => {
  await pushChanges(users.owner, changes);
  const laterDate = '2026-01-02T00:00:00.000Z';
  const removal = { updated_at: laterDate, deleted_at: laterDate };
  const strangerRoutine = { ...routine, id: '10000000-0000-4000-8000-00000000000a' };
  const strangerExercise = { ...exercise, id: '10000000-0000-4000-8000-00000000000b' };
  const strangerParents = { routine_id: strangerRoutine.id, exercise_id: strangerExercise.id };
  const strangerRoutineExercise = {
    ...routineExercise,
    ...strangerParents,
    id: '10000000-0000-4000-8000-00000000000c',
  };

  // Their own parents pass the references, so only row level security can stop them.
  await expect(
    pushChanges(users.stranger, {
      ...noChanges,
      routines: [strangerRoutine],
      exercises: [strangerExercise],
      routine_exercises: [{ ...routineExercise, ...strangerParents, ...removal }],
    }),
  ).rejects.toThrow('row-level security');
  await expect(
    pushChanges(users.stranger, {
      routines: [strangerRoutine],
      exercises: [strangerExercise],
      routine_exercises: [strangerRoutineExercise],
      planned_sets: [{ ...firstSet, routine_exercise_id: strangerRoutineExercise.id, ...removal }],
    }),
  ).rejects.toThrow('row-level security');
  for (const table of ['routine_exercises', 'planned_sets']) {
    // Without reading any column, so the rule for reading does not hide the rows.
    await runAsUser(users.stranger, `UPDATE gym.${table} SET deleted_at = now()`);
    await expect(
      runAsUser(users.owner, `UPDATE gym.${table} SET user_id = '${users.stranger}'`),
    ).rejects.toThrow('permission denied');
  }

  expect(await runSql('SELECT id, deleted_at FROM gym.routine_exercises')).toEqual([
    { id: routineExercise.id, deleted_at: null },
  ]);
  expect(
    await runSql('SELECT id, reps, weight_unit, deleted_at FROM gym.planned_sets ORDER BY id'),
  ).toEqual([
    { id: firstSet.id, reps: 12, weight_unit: 'lb', deleted_at: null },
    { id: secondSet.id, reps: 10, weight_unit: 'lb', deleted_at: null },
  ]);
});

it('returns only the rows changed after the cursor', async () => {
  await pushChanges(users.owner, changes);
  const everything = await pullChanges(users.owner, 0);
  expect(listIds(everything)).toEqual({
    routines: [routine.id],
    exercises: [exercise.id],
    routine_exercises: [routineExercise.id],
    planned_sets: [firstSet.id, secondSet.id],
  });

  const newRoutine = { ...routine, id: '00000000-0000-4000-8000-00000000000f', name: 'Rutina B' };
  const newSet = { ...firstSet, id: '00000000-0000-4000-8000-000000000010', position: 3 };
  await pushChanges(users.owner, {
    ...noChanges,
    routines: [newRoutine],
    planned_sets: [newSet],
  });

  const news = await pullChanges(users.owner, everything.cursor);
  expect(news).toEqual({
    ...noChanges,
    cursor: expect.any(Number),
    routines: [{ ...newRoutine, ...serverDates }],
    planned_sets: [{ ...newSet, ...serverDates }],
  });
  expect(await pullChanges(users.owner, news.cursor)).toEqual({
    ...noChanges,
    cursor: news.cursor,
  });
});

it('returns edits and deletions made after the cursor', async () => {
  await pushChanges(users.owner, changes);
  const { cursor } = await pullChanges(users.owner, 0);
  const laterDate = '2026-01-02T00:00:00.000Z';
  const laterServerDate = '2026-01-02T00:00:00+00:00';

  await pushChanges(users.owner, {
    routines: [{ ...routine, name: 'Rutina de pierna', updated_at: laterDate }],
    exercises: [],
    routine_exercises: [{ ...routineExercise, updated_at: laterDate, deleted_at: laterDate }],
    planned_sets: [
      { ...firstSet, reps: 8, updated_at: laterDate },
      { ...secondSet, updated_at: laterDate, deleted_at: laterDate },
    ],
  });

  const news = await pullChanges(users.owner, cursor);
  const edit = { ...serverDates, updated_at: laterServerDate };
  const deletion = { ...edit, deleted_at: laterServerDate };
  expect(news.routines).toEqual([{ ...routine, ...edit, name: 'Rutina de pierna' }]);
  expect(news.exercises).toEqual([]);
  expect(news.routine_exercises).toEqual([{ ...routineExercise, ...deletion }]);
  expect(news.planned_sets).toHaveLength(2);
  expect(news.planned_sets).toEqual(
    expect.arrayContaining([
      { ...firstSet, ...edit, reps: 8 },
      { ...secondSet, ...deletion },
    ]),
  );
});

it('does not advance the cursor for a change that lost the conflict', async () => {
  await pushChanges(users.owner, changes);
  const { cursor } = await pullChanges(users.owner, 0);

  const olderDate = '2025-12-31T00:00:00.000Z';
  await pushChanges(users.owner, {
    routines: [{ ...routine, name: 'Rutina vieja', updated_at: olderDate }],
    exercises: [{ ...exercise, name: 'Press viejo' }],
    routine_exercises: [{ ...routineExercise, updated_at: olderDate }],
    planned_sets: [{ ...firstSet, reps: 1, weight_unit: 'kg', updated_at: olderDate }],
  });

  expect(await pullChanges(users.owner, cursor)).toEqual({ ...noChanges, cursor });
});

it('returns rows saved before this version', async () => {
  await stopPostgres();
  const applyThisVersion = await startPostgresBefore('20261230300000_download_changes.sql');
  await pushChangesWithUnitPerExercise(users.owner, changesWithUnitPerExercise);

  await applyThisVersion();

  const everything = await pullChanges(users.owner, 0);
  expect(listIds(everything)).toEqual({
    routines: [routine.id],
    exercises: [exercise.id],
    routine_exercises: [routineExercise.id],
    planned_sets: [firstSet.id, secondSet.id],
  });
  expect(await pullChanges(users.owner, everything.cursor)).toEqual({
    ...noChanges,
    cursor: everything.cursor,
  });
});

it('gives saved sets the unit of their exercise', async () => {
  await stopPostgres();
  const applyThisVersion = await startPostgresBefore('20261230400000_weight_unit_per_set.sql');
  const exerciseInKilograms = {
    ...routineExercise,
    id: '00000000-0000-4000-8000-000000000011',
    weight_unit: 'kg',
  };
  const setInKilograms = {
    ...firstSet,
    id: '00000000-0000-4000-8000-000000000012',
    routine_exercise_id: exerciseInKilograms.id,
  };
  await pushChangesWithUnitPerExercise(users.owner, {
    ...changesWithUnitPerExercise,
    routine_exercises: [{ ...routineExercise, weight_unit: 'lb' }, exerciseInKilograms],
    planned_sets: [firstSet, secondSet, setInKilograms],
  });

  await applyThisVersion();

  const { planned_sets: savedSets } = await pullChanges(users.owner, 0);
  expect(savedSets).toHaveLength(3);
  expect(savedSets).toEqual(
    expect.arrayContaining([
      { ...firstSet, ...serverDates, weight_unit: 'lb' },
      { ...secondSet, ...serverDates, weight_unit: 'lb' },
      { ...setInKilograms, ...serverDates, weight_unit: 'kg' },
    ]),
  );
});

it('rejects uploads and downloads from older apps', async () => {
  const batch = JSON.stringify(changesWithUnitPerExercise);

  for (const upload of ['push_changes', 'push_changes_v2']) {
    await expect(
      runAsUser(users.owner, `SELECT gym.${upload}(changes => $1)`, [batch]),
    ).rejects.toThrow('does not exist');
  }
  await expect(runAsUser(users.owner, 'SELECT gym.pull_changes()')).rejects.toThrow(
    'does not exist',
  );
  await expect(
    runAsUser(users.owner, 'SELECT gym.pull_changes_v2(previous_cursor => 0)'),
  ).rejects.toThrow('does not exist');

  expect(await pullChanges(users.owner, 0)).toEqual({ ...noChanges, cursor: 0 });
});

it('saves a workout with its exercises and sets, applied only once', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  await pushChanges(users.owner, changesWithWorkout);

  expect(
    await runSql('SELECT id, routine_id, routine_name, started_at, finished_at FROM gym.workouts'),
  ).toEqual([
    {
      id: workout.id,
      routine_id: routine.id,
      routine_name: 'Rutina A',
      started_at: new Date('2026-01-01T10:00:00.000Z'),
      finished_at: new Date('2026-01-01T10:48:20.120Z'),
    },
  ]);
  expect(
    await runSql('SELECT id, workout_id, exercise_id, name, position FROM gym.workout_exercises'),
  ).toEqual([
    {
      id: workoutExercise.id,
      workout_id: workout.id,
      exercise_id: exercise.id,
      name: 'Press de banca',
      position: 1,
    },
  ]);
  expect(
    await runSql(
      `SELECT id, workout_exercise_id, position, planned_reps, planned_weight::float, weight_unit,
         reps, weight::float, completed_at
       FROM gym.workout_sets ORDER BY position`,
    ),
  ).toEqual([
    {
      id: completedSet.id,
      workout_exercise_id: workoutExercise.id,
      position: 1,
      planned_reps: 12,
      planned_weight: 22.5,
      weight_unit: 'lb',
      reps: 11,
      weight: 25,
      completed_at: new Date('2026-01-01T10:05:00.000Z'),
    },
    {
      id: pendingSet.id,
      workout_exercise_id: workoutExercise.id,
      position: 2,
      planned_reps: 10,
      planned_weight: null,
      weight_unit: 'lb',
      reps: null,
      weight: null,
      completed_at: null,
    },
  ]);
});

it('saves nothing when part of a workout is invalid', async () => {
  const orphanSet = { ...pendingSet, workout_exercise_id: '00000000-0000-4000-8000-0000000000ff' };

  await expect(
    pushChanges(users.owner, { ...changesWithWorkout, workout_sets: [completedSet, orphanSet] }),
  ).rejects.toThrow('foreign key');

  expect(
    await runSql(`
      SELECT (SELECT count(*) FROM gym.routines)::int AS routines,
        (SELECT count(*) FROM gym.workouts)::int AS workouts,
        (SELECT count(*) FROM gym.workout_exercises)::int AS workout_exercises,
        (SELECT count(*) FROM gym.workout_sets)::int AS workout_sets
    `),
  ).toEqual([{ routines: 0, workouts: 0, workout_exercises: 0, workout_sets: 0 }]);
});

it('rejects a workout in progress', async () => {
  const workoutInProgress = { ...workout, finished_at: null };

  await expect(
    pushChanges(users.owner, { ...changesWithWorkout, workouts: [workoutInProgress] }),
  ).rejects.toThrow('not-null');

  expect(await runSql('SELECT id FROM gym.workouts')).toEqual([]);
});

it('returns only the workouts saved after the cursor', async () => {
  await pushChanges(users.owner, changes);
  const { cursor } = await pullChanges(users.owner, 0);

  await pushChanges(users.owner, changesWithWorkout);

  const news = await pullChanges(users.owner, cursor);
  expect(news).toEqual({
    ...noChanges,
    cursor: expect.any(Number),
    workouts: [
      {
        ...workout,
        ...serverDates,
        started_at: '2026-01-01T10:00:00+00:00',
        finished_at: '2026-01-01T10:48:20.12+00:00',
      },
    ],
    workout_exercises: [{ ...workoutExercise, ...serverDates }],
    workout_sets: expect.any(Array),
  });
  expect(news.workout_sets).toHaveLength(2);
  expect(news.workout_sets).toEqual(
    expect.arrayContaining([
      { ...completedSet, ...serverDates, completed_at: '2026-01-01T10:05:00+00:00' },
      { ...pendingSet, ...serverDates },
    ]),
  );
  expect(await pullChanges(users.owner, news.cursor)).toEqual({
    ...noChanges,
    cursor: news.cursor,
  });

  // A repeated upload does not make the phones download the workout again.
  await pushChanges(users.owner, changesWithWorkout);
  expect(await pullChanges(users.owner, news.cursor)).toEqual({
    ...noChanges,
    cursor: news.cursor,
  });
});

it('does not let a user read the workouts of another or add to them', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  const strangerParents = {
    routines: [{ ...routine, id: '10000000-0000-4000-8000-00000000000a' }],
    exercises: [{ ...exercise, id: '10000000-0000-4000-8000-00000000000b' }],
  };
  const intrusions = {
    workouts: { ...workout, id: '10000000-0000-4000-8000-000000000021' },
    workout_exercises: {
      ...workoutExercise,
      id: '10000000-0000-4000-8000-000000000022',
      exercise_id: strangerParents.exercises[0].id,
    },
    workout_sets: { ...completedSet, id: '10000000-0000-4000-8000-000000000023' },
  };

  expect(await pullChanges(users.stranger, 0)).toEqual({ ...noChanges, cursor: 0 });
  for (const [table, row] of Object.entries(intrusions)) {
    expect(await runAsUser(users.stranger, `SELECT id FROM gym.${table}`)).toEqual([]);
    await expect(
      pushChanges(users.stranger, { ...strangerParents, [table]: [row] }),
    ).rejects.toThrow('foreign key');
    await expect(
      runAsUser(
        users.stranger,
        `INSERT INTO gym.${table}
         SELECT (jsonb_populate_record(null::gym.${table}, $1)).*`,
        [JSON.stringify({ ...row, exercise_id: exercise.id, user_id: users.owner })],
      ),
    ).rejects.toThrow('row-level security');
  }

  expect(await runSql('SELECT id FROM gym.workouts')).toEqual([{ id: workout.id }]);
  expect(await runSql('SELECT id FROM gym.workout_exercises')).toEqual([
    { id: workoutExercise.id },
  ]);
  expect(await runSql('SELECT id FROM gym.workout_sets ORDER BY position')).toEqual([
    { id: completedSet.id },
    { id: pendingSet.id },
  ]);
});

it('still accepts changes from the app without workouts in the backup', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  const newRoutine = { ...routine, id: '00000000-0000-4000-8000-00000000000f', name: 'Rutina B' };
  const batchOfPreviousApp = {
    routines: [newRoutine],
    exercises: [],
    routine_exercises: [],
    planned_sets: [{ ...firstSet, reps: 8, updated_at: '2026-01-02T00:00:00.000Z' }],
  };

  await runAsUser(users.owner, 'SELECT gym.push_changes_v3(changes => $1)', [
    JSON.stringify(batchOfPreviousApp),
  ]);

  const [{ reply }] = await runAsUser(
    users.owner,
    'SELECT gym.pull_changes_v3(previous_cursor => 0) AS reply',
  );
  expect(reply).toEqual({
    cursor: expect.any(Number),
    routines: expect.arrayContaining([
      { ...routine, ...serverDates },
      { ...newRoutine, ...serverDates },
    ]),
    exercises: [withoutTypes({ ...exercise, ...serverDates })],
    routine_exercises: [{ ...routineExerciseWithoutRest, ...serverDates }],
    planned_sets: expect.arrayContaining([
      withoutTypes({
        ...firstSet,
        ...serverDates,
        reps: 8,
        updated_at: '2026-01-02T00:00:00+00:00',
      }),
      withoutTypes({ ...secondSet, ...serverDates }),
    ]),
  });
});

it('still accepts changes from the previous app', async () => {
  const { deleted_at: _deletedAt, ...workoutOfPreviousApp } = workout;
  const [completedSetOfPreviousApp, pendingSetOfPreviousApp] = [completedSet, pendingSet].map(
    ({ corrected_at: _correctedAt, ...set }) => withoutTypes(set),
  );
  const batchOfPreviousApp = {
    ...changesWithWorkout,
    workouts: [workoutOfPreviousApp],
    workout_sets: [completedSetOfPreviousApp, pendingSetOfPreviousApp],
  };
  await pushChangesOfPreviousApp(batchOfPreviousApp);
  const laterDate = '2026-01-03T00:00:00.000Z';
  await pushChanges(users.owner, {
    ...noChanges,
    workouts: [{ ...workout, updated_at: laterDate, deleted_at: laterDate }],
    workout_sets: [correct(completedSet, { reps: 9 }, laterDate)],
  });

  // It uploads them again when the reply was lost, and restores nothing.
  await pushChangesOfPreviousApp(batchOfPreviousApp);

  const { workouts, workout_sets: savedSets } = await pullChanges(users.owner, 0);
  expect(workouts).toEqual([
    expect.objectContaining({ id: workout.id, deleted_at: '2026-01-03T00:00:00+00:00' }),
  ]);
  expect(savedSets).toHaveLength(2);
  expect(savedSets).toContainEqual(expect.objectContaining({ id: completedSet.id, reps: 9 }));
  const laterServerDate = '2026-01-03T00:00:00+00:00';
  const [{ reply }] = await runAsUser(
    users.owner,
    'SELECT gym.pull_changes_v4(previous_cursor => 0) AS reply',
  );
  expect(reply).toEqual({
    cursor: expect.any(Number),
    routines: [{ ...routine, ...serverDates }],
    exercises: [withoutTypes({ ...exercise, ...serverDates })],
    routine_exercises: [{ ...routineExerciseWithoutRest, ...serverDates }],
    planned_sets: expect.any(Array),
    // It does not know deletions, so it keeps showing the workout.
    workouts: [
      {
        ...workoutOfPreviousApp,
        ...serverDates,
        started_at: '2026-01-01T10:00:00+00:00',
        finished_at: '2026-01-01T10:48:20.12+00:00',
        updated_at: laterServerDate,
      },
    ],
    workout_exercises: [withoutTypes({ ...workoutExercise, ...serverDates })],
    workout_sets: expect.arrayContaining([
      {
        ...completedSetOfPreviousApp,
        ...serverDates,
        reps: 9,
        completed_at: '2026-01-01T10:05:00+00:00',
        updated_at: laterServerDate,
      },
      { ...pendingSetOfPreviousApp, ...serverDates },
    ]),
  });
});

it('keeps the newest correction of a set', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  const newestDate = '2026-01-03T00:00:00.000Z';
  const olderDate = '2026-01-02T00:00:00.000Z';

  await pushChanges(users.owner, {
    ...noChanges,
    workout_sets: [
      correct(completedSet, { reps: null, weight: null, completed_at: null }, newestDate),
      correct(pendingSet, { reps: 9, weight: 20, completed_at: workout.finished_at }, olderDate),
    ],
  });
  await pushChanges(users.owner, {
    ...noChanges,
    workout_sets: [
      correct(completedSet, { reps: 5, weight: 50 }, olderDate),
      correct(pendingSet, { reps: 8, weight: null, completed_at: workout.finished_at }, newestDate),
    ],
  });

  const { workout_sets: savedSets } = await pullChanges(users.owner, 0);
  const correctionDates = {
    created_at: serverDates.created_at,
    updated_at: '2026-01-03T00:00:00+00:00',
    corrected_at: '2026-01-03T00:00:00+00:00',
  };
  expect(savedSets).toHaveLength(2);
  expect(savedSets).toEqual(
    expect.arrayContaining([
      { ...completedSet, ...correctionDates, reps: null, weight: null, completed_at: null },
      {
        ...pendingSet,
        ...correctionDates,
        reps: 8,
        weight: null,
        completed_at: '2026-01-01T10:48:20.12+00:00',
      },
    ]),
  );

  // Otherwise, a phone with its clock ahead would win over every later correction.
  await pushChanges(users.owner, {
    ...noChanges,
    workout_sets: [correct(completedSet, { reps: 7 }, '2100-01-01T00:00:00.000Z')],
  });
  expect(
    await runSql(`
      SELECT reps, corrected_at <= now() AS is_correction_limited, updated_at <= now() AS is_limited
      FROM gym.workout_sets WHERE id = '${completedSet.id}'
    `),
  ).toEqual([{ reps: 7, is_correction_limited: true, is_limited: true }]);
});

it('keeps a workout deleted when a correction arrives', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  const { cursor } = await pullChanges(users.owner, 0);
  // Older than the saved row: a deletion does not depend on its date.
  const deletedAt = '2025-12-31T00:00:00.000Z';
  const laterDate = '2026-01-03T00:00:00.000Z';

  await pushChanges(users.owner, {
    ...noChanges,
    workouts: [{ ...workout, updated_at: deletedAt, deleted_at: deletedAt }],
  });
  await pushChanges(users.owner, {
    ...noChanges,
    workouts: [{ ...workout, updated_at: laterDate }],
    workout_sets: [correct(completedSet, { reps: 9 }, laterDate)],
  });

  const news = await pullChanges(users.owner, cursor);
  expect(news.workouts).toEqual([
    {
      ...workout,
      ...serverDates,
      started_at: '2026-01-01T10:00:00+00:00',
      finished_at: '2026-01-01T10:48:20.12+00:00',
      updated_at: '2025-12-31T00:00:00+00:00',
      deleted_at: '2025-12-31T00:00:00+00:00',
    },
  ]);
  expect(news.workout_sets).toEqual([expect.objectContaining({ id: completedSet.id, reps: 9 })]);

  // One finished and deleted offline arrives already deleted.
  const deletedOffline = { ...workout, id: '00000000-0000-4000-8000-000000000031' };
  await pushChanges(users.owner, {
    ...noChanges,
    workouts: [{ ...deletedOffline, deleted_at: laterDate }],
  });
  const { workouts } = await pullChanges(users.owner, news.cursor);
  expect(workouts).toEqual([
    expect.objectContaining({ id: deletedOffline.id, deleted_at: '2026-01-03T00:00:00+00:00' }),
  ]);
});

it('ignores a workout finished again by a restored device', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  await pushChanges(users.owner, {
    ...noChanges,
    workout_sets: [correct(completedSet, { reps: 9 }, '2026-01-03T00:00:00.000Z')],
  });
  const { cursor } = await pullChanges(users.owner, 0);

  const laterDate = '2026-01-05T00:00:00.000Z';
  await pushChanges(users.owner, {
    ...changesWithWorkout,
    workouts: [{ ...workout, finished_at: laterDate, updated_at: laterDate }],
    workout_exercises: [{ ...workoutExercise, name: 'Fondos', updated_at: laterDate }],
    workout_sets: [
      { ...completedSet, reps: 5, completed_at: laterDate, updated_at: laterDate },
      { ...pendingSet, reps: 5, completed_at: laterDate, updated_at: laterDate },
    ],
  });

  expect(await pullChanges(users.owner, cursor)).toEqual({ ...noChanges, cursor });
});

it('does not let a user correct or delete workouts of another', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  const laterDate = '2026-01-03T00:00:00.000Z';
  const strangerRoutine = { ...routine, id: '10000000-0000-4000-8000-00000000000a' };
  const strangerExercise = { ...exercise, id: '10000000-0000-4000-8000-00000000000b' };
  const strangerWorkout = {
    ...workout,
    id: '10000000-0000-4000-8000-000000000021',
    routine_id: strangerRoutine.id,
  };
  const strangerWorkoutExercise = {
    ...workoutExercise,
    id: '10000000-0000-4000-8000-000000000022',
    workout_id: strangerWorkout.id,
    exercise_id: strangerExercise.id,
  };
  const correction = correct(completedSet, { reps: 1 }, laterDate);

  // Their own parents pass the references, so only row level security can stop them.
  await expect(
    pushChanges(users.stranger, {
      ...noChanges,
      routines: [strangerRoutine],
      workouts: [{ ...workout, routine_id: strangerRoutine.id, deleted_at: laterDate }],
    }),
  ).rejects.toThrow('row-level security');
  await expect(
    pushChanges(users.stranger, {
      ...noChanges,
      routines: [strangerRoutine],
      exercises: [strangerExercise],
      workouts: [strangerWorkout],
      workout_exercises: [strangerWorkoutExercise],
      workout_sets: [{ ...correction, workout_exercise_id: strangerWorkoutExercise.id }],
    }),
  ).rejects.toThrow('row-level security');
  // Without reading any column, so the rule for reading does not hide the rows.
  await runAsUser(users.stranger, 'UPDATE gym.workouts SET deleted_at = now()');
  await runAsUser(users.stranger, 'UPDATE gym.workout_sets SET reps = 1');
  for (const change of [
    `workouts SET user_id = '${users.stranger}'`,
    `workouts SET routine_name = 'Otra'`,
    `workout_exercises SET name = 'Otro'`,
    `workout_sets SET user_id = '${users.stranger}'`,
    `workout_sets SET planned_reps = 1`,
  ]) {
    await expect(runAsUser(users.owner, `UPDATE gym.${change}`)).rejects.toThrow(
      'permission denied',
    );
  }

  expect(await runSql('SELECT id, deleted_at FROM gym.workouts')).toEqual([
    { id: workout.id, deleted_at: null },
  ]);
  expect(await runSql('SELECT id, reps FROM gym.workout_sets ORDER BY id')).toEqual([
    { id: completedSet.id, reps: 11 },
    { id: pendingSet.id, reps: null },
  ]);
});

it('saves and returns the rest time', async () => {
  const withoutRest = { ...routineExercise, id: '00000000-0000-4000-8000-000000000041' };
  const withRest = { ...routineExercise, rest_seconds: 90 };

  await pushChanges(users.owner, { ...changes, routine_exercises: [withRest, withoutRest] });

  const { routine_exercises: savedExercises } = await pullChanges(users.owner, 0);
  expect(savedExercises).toHaveLength(2);
  expect(savedExercises).toEqual(
    expect.arrayContaining([
      { ...withRest, ...serverDates },
      { ...withoutRest, ...serverDates },
    ]),
  );
});

it('keeps the newest rest time, and a deletion always wins', async () => {
  await pushRest({ rest_seconds: 90 });

  await pushRest({ rest_seconds: 120, updated_at: '2026-01-03T00:00:00.000Z' });
  await pushRest({ rest_seconds: 60, updated_at: '2026-01-02T00:00:00.000Z' });
  expect(await readRest()).toEqual([{ rest_seconds: 120, is_deleted: false }]);

  await pushRest({ rest_seconds: null, updated_at: '2026-01-04T00:00:00.000Z' });
  expect(await readRest()).toEqual([{ rest_seconds: null, is_deleted: false }]);

  // Its date is older than the one of the saved row: a deletion does not depend on it.
  const deletedAt = '2026-01-02T00:00:00.000Z';
  await pushRest({ rest_seconds: 45, updated_at: deletedAt, deleted_at: deletedAt });
  await pushRest({ rest_seconds: 300, updated_at: '2026-01-05T00:00:00.000Z' });
  expect(await readRest()).toEqual([{ rest_seconds: 45, is_deleted: true }]);
});

it('rejects a rest time out of range', async () => {
  for (const restSeconds of [0, 14, 601]) {
    await expect(pushRest({ rest_seconds: restSeconds })).rejects.toThrow('check constraint');
  }
  expect(await runSql('SELECT id FROM gym.routines')).toEqual([]);

  await pushRest({ rest_seconds: 15 });
  expect(await readRest()).toEqual([{ rest_seconds: 15, is_deleted: false }]);
  await pushRest({ rest_seconds: 600, updated_at: '2026-01-02T00:00:00.000Z' });
  expect(await readRest()).toEqual([{ rest_seconds: 600, is_deleted: false }]);
});

it('keeps the rest time when an older app changes the exercise', async () => {
  await pushRest({ rest_seconds: 90 });
  const laterDate = '2026-01-02T00:00:00.000Z';

  await runAsUser(users.owner, 'SELECT gym.push_changes_v5(changes => $1)', [
    JSON.stringify({
      ...changes,
      routine_exercises: [{ ...routineExerciseWithoutRest, updated_at: laterDate }],
    }),
  ]);

  const edit = { ...serverDates, updated_at: '2026-01-02T00:00:00+00:00' };
  const { routine_exercises: savedExercises } = await pullChanges(users.owner, 0);
  expect(savedExercises).toEqual([{ ...routineExercise, ...edit, rest_seconds: 90 }]);
  const [{ reply }] = await runAsUser(
    users.owner,
    'SELECT gym.pull_changes_v5(previous_cursor => 0) AS reply',
  );
  expect(reply).toMatchObject({ routine_exercises: [{ ...routineExerciseWithoutRest, ...edit }] });
});

it('saves and returns types and times', async () => {
  await pushChanges(users.owner, timedChanges);

  expect(await pullChanges(users.owner, 0)).toEqual({
    ...noChanges,
    cursor: expect.any(Number),
    routines: [{ ...routine, ...serverDates }],
    exercises: expect.arrayContaining([
      { ...timedExercise, ...serverDates },
      { ...cardioExercise, ...serverDates },
    ]),
    routine_exercises: [{ ...routineExercise, ...serverDates }],
    planned_sets: [{ ...timedSet, ...serverDates }],
    workouts: [expect.objectContaining({ id: workout.id })],
    workout_exercises: [{ ...timedWorkoutExercise, ...serverDates }],
    workout_sets: expect.arrayContaining([
      { ...loggedTime, ...serverDates, completed_at: '2026-01-01T10:05:00+00:00' },
      { ...pendingTime, ...serverDates },
    ]),
  });
});

it('keeps the newest time, and a deletion always wins', async () => {
  const newestDate = '2026-01-03T00:00:00.000Z';
  const olderDate = '2026-01-02T00:00:00.000Z';
  await pushChanges(users.owner, timedChanges);

  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [{ ...timedSet, duration_seconds: 90, updated_at: newestDate }],
    workout_sets: [correct(loggedTime, { duration_seconds: 58 }, newestDate)],
  });
  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [{ ...timedSet, duration_seconds: 30, updated_at: olderDate }],
    workout_sets: [correct(loggedTime, { duration_seconds: 10 }, olderDate)],
  });
  expect(await readTimes()).toEqual([{ planned: 90, done: 58, is_deleted: false }]);

  // Its date is older than the one of the saved row: a deletion does not depend on it.
  const deletion = { updated_at: olderDate, deleted_at: olderDate };
  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [{ ...timedSet, duration_seconds: 45, ...deletion }],
  });
  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [{ ...timedSet, duration_seconds: 120, updated_at: '2026-01-04T00:00:00.000Z' }],
  });
  expect(await readTimes()).toEqual([{ planned: 45, done: 58, is_deleted: true }]);
});

it('rejects a set without reps or time, or with both', async () => {
  const invalidPlans = [
    { reps: null, duration_seconds: null },
    { reps: 12, duration_seconds: 60 },
    { reps: null, duration_seconds: 0 },
    { reps: null, duration_seconds: 36_000 },
  ];
  for (const plan of invalidPlans) {
    await expect(
      pushChanges(users.owner, { ...timedChanges, planned_sets: [{ ...timedSet, ...plan }] }),
    ).rejects.toThrow('check constraint');
  }

  const invalidSets = [
    { ...loggedTime, planned_duration_seconds: null },
    { ...loggedTime, planned_reps: 12 },
    { ...loggedTime, duration_seconds: null },
    { ...loggedTime, reps: 12 },
    { ...loggedTime, duration_seconds: 0 },
    { ...loggedTime, planned_duration_seconds: 36_000 },
    { ...pendingTime, duration_seconds: 45 },
  ];
  for (const invalidSet of invalidSets) {
    await expect(
      pushChanges(users.owner, { ...timedChanges, workout_sets: [invalidSet] }),
    ).rejects.toThrow('check constraint');
  }
  await expect(
    pushChanges(users.owner, {
      ...timedChanges,
      exercises: [timedExercise, { ...cardioExercise, type: 'distance' }],
    }),
  ).rejects.toThrow('check constraint');
  expect(await runSql('SELECT id FROM gym.routines')).toEqual([]);

  const longestSet = { ...timedSet, duration_seconds: 35_999 };
  await pushChanges(users.owner, { ...timedChanges, planned_sets: [longestSet] });
  expect(await readTimes()).toEqual([{ planned: 35_999, done: 52, is_deleted: false }]);
});

it('accepts changes from the previous app', async () => {
  const batchOfPreviousApp = Object.fromEntries(
    Object.entries(changesWithWorkout).map(([table, rows]) => [table, rows.map(withoutTypes)]),
  );
  const pushAsPreviousApp = (batch: object) =>
    runAsUser(users.owner, 'SELECT gym.push_changes_v6(changes => $1)', [JSON.stringify(batch)]);
  const previousReply = 'SELECT gym.pull_changes_v6(previous_cursor => 0) AS reply';

  await pushAsPreviousApp(batchOfPreviousApp);
  expect(await pullChanges(users.owner, 0)).toMatchObject({
    exercises: [{ id: exercise.id, type: 'reps' }],
    workout_exercises: [{ id: workoutExercise.id, type: 'reps' }],
  });
  const [{ reply }] = await runAsUser(users.owner, previousReply);
  expect(reply).toMatchObject({
    exercises: [withoutTypes({ ...exercise, ...serverDates })],
    planned_sets: expect.arrayContaining([withoutTypes({ ...firstSet, ...serverDates })]),
  });

  // It cannot save a timed exercise that already exists, but what it changes is still uploaded.
  const laterDate = '2026-01-02T00:00:00.000Z';
  const newTimedSet = { ...timedSet, id: '00000000-0000-4000-8000-000000000052' };
  await pushChanges(users.owner, { ...noChanges, planned_sets: [newTimedSet] });
  await pushAsPreviousApp({
    ...noChanges,
    planned_sets: [withoutTypes({ ...firstSet, reps: 8, updated_at: laterDate })],
    workout_sets: [withoutTypes(correct(completedSet, { reps: 9 }, laterDate))],
  });

  const { planned_sets: plannedSets, workout_sets: workoutSets } = await pullChanges(
    users.owner,
    0,
  );
  expect(plannedSets).toHaveLength(3);
  expect(plannedSets).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: firstSet.id, reps: 8, duration_seconds: null }),
      expect.objectContaining({ id: newTimedSet.id, reps: null, duration_seconds: 60 }),
    ]),
  );
  expect(workoutSets).toContainEqual(expect.objectContaining({ id: completedSet.id, reps: 9 }));
});

it('saves and returns sets to failure', async () => {
  await pushChanges(users.owner, {
    ...changesWithWorkout,
    planned_sets: [setToFailure, secondSet],
    workout_sets: [loggedToFailure, pendingToFailure],
  });

  const { planned_sets: plannedSets, workout_sets: workoutSets } = await pullChanges(
    users.owner,
    0,
  );
  expect(plannedSets).toHaveLength(2);
  expect(plannedSets).toEqual(
    expect.arrayContaining([
      { ...setToFailure, ...serverDates },
      { ...secondSet, ...serverDates },
    ]),
  );
  expect(workoutSets).toHaveLength(2);
  expect(workoutSets).toEqual(
    expect.arrayContaining([
      { ...loggedToFailure, ...serverDates, completed_at: '2026-01-01T10:05:00+00:00' },
      { ...pendingToFailure, ...serverDates },
    ]),
  );
});

it('keeps the newest mark, and a deletion always wins', async () => {
  const newestDate = '2026-01-03T00:00:00.000Z';
  const olderDate = '2026-01-02T00:00:00.000Z';
  await pushChanges(users.owner, changes);

  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [
      { ...setToFailure, updated_at: newestDate },
      { ...secondSet, reps: null, is_to_failure: true, updated_at: olderDate },
    ],
  });
  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [
      { ...firstSet, updated_at: olderDate },
      { ...secondSet, reps: 6, updated_at: newestDate },
    ],
  });
  expect(await readMarks()).toEqual([
    { is_to_failure: true, reps: null, is_deleted: false },
    { is_to_failure: false, reps: 6, is_deleted: false },
  ]);

  // Its date is older than the one of the saved row: a deletion does not depend on it.
  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [{ ...firstSet, updated_at: olderDate, deleted_at: olderDate }],
  });
  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [{ ...setToFailure, updated_at: '2026-01-04T00:00:00.000Z' }],
  });
  expect(await readMarks()).toEqual([
    { is_to_failure: false, reps: 12, is_deleted: true },
    { is_to_failure: false, reps: 6, is_deleted: false },
  ]);
});

it('rejects a planned set to failure with reps or time, and one without the mark or a target', async () => {
  const invalidPlans = [
    { ...setToFailure, reps: 12 },
    { ...setToFailure, duration_seconds: 60 },
    { ...setToFailure, is_to_failure: false },
    { ...setToFailure, is_to_failure: null },
  ];
  for (const invalidPlan of invalidPlans) {
    await expect(
      pushChanges(users.owner, { ...changes, planned_sets: [invalidPlan] }),
    ).rejects.toThrow('constraint');
  }

  const invalidSets = [
    { ...loggedToFailure, planned_reps: 12 },
    { ...loggedToFailure, planned_duration_seconds: 60 },
    { ...loggedToFailure, is_to_failure: false },
    { ...loggedToFailure, reps: null },
    { ...pendingToFailure, reps: 9 },
  ];
  for (const invalidSet of invalidSets) {
    await expect(
      pushChanges(users.owner, { ...changesWithWorkout, workout_sets: [invalidSet] }),
    ).rejects.toThrow('check constraint');
  }
  expect(await runSql('SELECT id FROM gym.routines')).toEqual([]);

  // Also when it changes a set that was valid.
  await pushChanges(users.owner, { ...changes, planned_sets: [setToFailure] });
  await expect(
    pushChanges(users.owner, {
      ...noChanges,
      planned_sets: [{ ...setToFailure, reps: 12, updated_at: '2026-01-02T00:00:00.000Z' }],
    }),
  ).rejects.toThrow('check constraint');
});

it('accepts uploads from the previous app, but not its downloads', async () => {
  const newestDate = '2026-01-03T00:00:00.000Z';
  const sets = [firstSet, secondSet].map(withoutMark);
  const pushAsPreviousApp = (batch: Changes) =>
    runAsUser(users.owner, 'SELECT gym.push_changes_v7(changes => $1)', [JSON.stringify(batch)]);

  await pushAsPreviousApp({
    ...changesWithWorkout,
    planned_sets: sets,
    workout_sets: [completedSet, pendingSet].map(withoutMark),
  });
  const { workout_sets: workoutSets } = await pullChanges(users.owner, 0);
  expect(workoutSets.map((set) => set.is_to_failure)).toEqual([false, false]);
  expect(await readMarks()).toEqual([
    { is_to_failure: false, reps: 12, is_deleted: false },
    { is_to_failure: false, reps: 10, is_deleted: false },
  ]);

  // It does not know that they are to failure now. Its newest version wins whole, and so does its
  // deletion.
  const mark = { reps: null, is_to_failure: true, updated_at: '2026-01-02T00:00:00.000Z' };
  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [
      { ...firstSet, ...mark },
      { ...secondSet, ...mark },
    ],
  });
  await pushAsPreviousApp({
    ...noChanges,
    planned_sets: [
      { ...sets[0], reps: 8, updated_at: newestDate },
      { ...sets[1], updated_at: newestDate, deleted_at: newestDate },
    ],
  });
  expect(await readMarks()).toEqual([
    { is_to_failure: false, reps: 8, is_deleted: false },
    { is_to_failure: false, reps: 10, is_deleted: true },
  ]);

  await expect(
    runAsUser(users.owner, 'SELECT gym.pull_changes_v7(previous_cursor => 0)'),
  ).rejects.toThrow('does not exist');
});

it('saves and returns incidents', async () => {
  const otherExercise = { ...workoutExercise, id: '00000000-0000-4000-8000-000000000061' };
  const incidentWithoutNotes = {
    ...incident,
    id: otherExercise.id,
    workout_exercise_id: otherExercise.id,
    reason: 'other',
    notes: null,
  };
  await pushChanges(users.owner, {
    ...changesWithWorkout,
    workout_exercises: [workoutExercise, otherExercise],
    workout_incidents: [incident, incidentWithoutNotes],
  });

  const { workout_incidents: incidents, cursor } = await pullChanges(users.owner, 0);
  expect(incidents).toHaveLength(2);
  expect(incidents).toEqual(
    expect.arrayContaining([
      { ...incident, ...serverDates },
      { ...incidentWithoutNotes, ...serverDates },
    ]),
  );
  expect(await pullChanges(users.owner, cursor)).toEqual({ ...noChanges, cursor });
});

it('rejects an incident of another user or with an unknown reason', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  await expect(
    pushChanges(users.stranger, { ...noChanges, workout_incidents: [incident] }),
  ).rejects.toThrow('foreign key');
  await expect(
    runAsUser(
      users.stranger,
      `INSERT INTO gym.workout_incidents
       SELECT (jsonb_populate_record(null::gym.workout_incidents, $1)).*`,
      [JSON.stringify({ ...incident, user_id: users.owner })],
    ),
  ).rejects.toThrow('row-level security');
  expect(await runSql('SELECT id FROM gym.workout_incidents')).toEqual([]);

  await runSql('TRUNCATE gym.routines, gym.exercises, gym.limited_dates CASCADE');
  const invalidIncidents = [
    { ...incident, reason: 'unknown' },
    { ...incident, reason: null },
    { ...incident, notes: 'a'.repeat(501) },
  ];
  for (const invalidIncident of invalidIncidents) {
    await expect(
      pushChanges(users.owner, { ...changesWithIncident, workout_incidents: [invalidIncident] }),
    ).rejects.toThrow('constraint');
  }
  expect(await runSql('SELECT id FROM gym.routines')).toEqual([]);

  await pushChanges(users.owner, changesWithIncident);
  expect(await runAsUser(users.stranger, 'SELECT id FROM gym.workout_incidents')).toEqual([]);
  expect(await pullChanges(users.stranger, 0)).toEqual({ ...noChanges, cursor: 0 });
});

it('accepts the same incident twice', async () => {
  await pushChanges(users.owner, changesWithIncident);
  await pushChanges(users.owner, changesWithIncident);
  // A restored device skipped the same exercise again before finishing the workout.
  await pushChanges(users.owner, {
    ...changesWithIncident,
    workout_incidents: [{ ...incident, reason: 'other', notes: null }],
  });
  const { workout_incidents: incidents } = await pullChanges(users.owner, 0);
  expect(incidents).toEqual([{ ...incident, ...serverDates }]);

  // The saved workout has the exercise done, so the restored device cannot skip it.
  await runSql('TRUNCATE gym.routines, gym.exercises, gym.limited_dates CASCADE');
  await pushChanges(users.owner, changesWithWorkout);
  await pushChanges(users.owner, changesWithIncident);
  expect((await pullChanges(users.owner, 0)).workout_incidents).toEqual([]);
});

it('keeps accepting the app from before skipped exercises', async () => {
  const pushAsPreviousApp = (batch: Changes) =>
    runAsUser(users.owner, 'SELECT gym.push_changes_v8(changes => $1)', [JSON.stringify(batch)]);

  await pushAsPreviousApp(changesWithWorkout);
  expect(await pullChanges(users.owner, 0)).toMatchObject({
    workout_exercises: [{ id: workoutExercise.id }],
    workout_incidents: [],
  });

  await runSql('TRUNCATE gym.routines, gym.exercises, gym.limited_dates CASCADE');
  await pushChanges(users.owner, changesWithIncident);
  const correction = correct(completedSet, { reps: 9 }, '2026-01-02T00:00:00.000Z');
  await pushAsPreviousApp({ ...noChanges, workout_sets: [correction] });
  const [{ reply }] = await runAsUser(
    users.owner,
    'SELECT gym.pull_changes_v8(previous_cursor => 0) AS reply',
  );
  expect(reply).toMatchObject({
    workout_exercises: [{ id: workoutExercise.id }],
    workout_sets: expect.arrayContaining([
      expect.objectContaining({ id: completedSet.id, reps: 9 }),
    ]),
  });
  expect(reply).not.toHaveProperty('workout_incidents');
  expect((await pullChanges(users.owner, 0)).workout_incidents).toHaveLength(1);
});

it('saves and returns the technique of an exercise', async () => {
  const exerciseWithTechnique = { ...exercise, ...technique };
  const longestTechnique = {
    instructions: 'á'.repeat(2_000),
    video_url: 'HTTP://example.com/'.padEnd(2_000, 'a'),
    notes: 'á'.repeat(500),
  };
  await pushChanges(users.owner, { ...changes, exercises: [exerciseWithTechnique] });
  const { exercises, cursor } = await pullChanges(users.owner, 0);
  expect(exercises).toEqual([{ ...exerciseWithTechnique, ...serverDates }]);

  // A later change is returned too, also when it removes something.
  await pushTechnique({ ...longestTechnique, updated_at: '2026-01-02T00:00:00.000Z' });
  await pushTechnique({
    ...longestTechnique,
    notes: null,
    updated_at: '2026-01-03T00:00:00.000Z',
  });
  const { exercises: changedExercises } = await pullChanges(users.owner, cursor);
  expect(changedExercises).toEqual([
    {
      ...exercise,
      ...longestTechnique,
      notes: null,
      ...serverDates,
      updated_at: '2026-01-03T00:00:00+00:00',
    },
  ]);

  const invalidValues = [
    { instructions: 'a'.repeat(2_001) },
    { video_url: 'https://example.com/'.padEnd(2_001, 'a') },
    { video_url: 'youtu.be/press-de-banca' },
    { video_url: 'javascript:alert(1)' },
    { notes: 'a'.repeat(501) },
  ];
  for (const invalidValue of invalidValues) {
    await expect(
      pushTechnique({ ...invalidValue, updated_at: '2026-01-04T00:00:00.000Z' }),
    ).rejects.toThrow('check constraint');
  }
});

it('keeps the newest change', async () => {
  await pushChanges(users.owner, { ...changes, exercises: [{ ...exercise, ...technique }] });
  await pushTechnique({ notes: 'Nuevas', updated_at: '2026-01-03T00:00:00.000Z' });
  const { cursor } = await pullChanges(users.owner, 0);
  await pushTechnique({ ...technique, updated_at: '2026-01-02T00:00:00.000Z' });
  expect(await readTechnique()).toEqual([{ instructions: null, video_url: null, notes: 'Nuevas' }]);
  expect(await pullChanges(users.owner, cursor)).toEqual({ ...noChanges, cursor });

  // A phone with its clock ahead does not win over every later change.
  await pushTechnique({ notes: 'Del futuro', updated_at: '2100-01-01T00:00:00.000Z' });
  // The clock of this Postgres counts milliseconds, and both batches can fit in one.
  await runSql('SELECT pg_sleep(0.01)');
  await pushTechnique({ notes: 'Últimas', updated_at: '2100-01-01T00:00:00.001Z' });
  expect(await readTechnique()).toEqual([
    { instructions: null, video_url: null, notes: 'Últimas' },
  ]);
  expect(await runSql('SELECT updated_at <= now() AS is_limited FROM gym.exercises')).toEqual([
    { is_limited: true },
  ]);
});

it('rejects changes to an exercise of another user, or to its name or type', async () => {
  const laterDate = '2026-01-02T00:00:00.000Z';
  await pushChanges(users.owner, { ...changes, exercises: [{ ...exercise, ...technique }] });

  await expect(
    pushChanges(users.stranger, {
      ...noChanges,
      exercises: [{ ...exercise, notes: 'Ajenas', updated_at: laterDate }],
    }),
  ).rejects.toThrow('row-level security');
  // Without reading any column, so the rule for reading does not hide the row.
  await runAsUser(users.stranger, "UPDATE gym.exercises SET notes = 'Ajenas'");
  expect(await readTechnique()).toEqual([technique]);

  for (const change of ["name = 'Fondos'", "type = 'time'", `user_id = '${users.stranger}'`]) {
    await expect(runAsUser(users.owner, `UPDATE gym.exercises SET ${change}`)).rejects.toThrow(
      'permission denied',
    );
  }
  await pushTechnique({ ...technique, name: 'Fondos', type: 'time', updated_at: laterDate });
  expect(await runSql('SELECT name, type FROM gym.exercises')).toEqual([
    { name: 'Press de banca', type: 'reps' },
  ]);
});

it('keeps accepting the previous app', async () => {
  const { instructions: _instructions, video_url: _videoUrl, notes: _notes, ...row } = exercise;
  const pushAsPreviousApp = (batch: Changes) =>
    runAsUser(users.owner, 'SELECT gym.push_changes_v9(changes => $1)', [JSON.stringify(batch)]);

  await pushAsPreviousApp({ ...changesWithIncident, exercises: [row] });
  expect((await pullChanges(users.owner, 0)).exercises).toEqual([{ ...exercise, ...serverDates }]);

  // It cannot remove a technique that it does not know.
  await pushTechnique({ ...technique, updated_at: '2026-01-02T00:00:00.000Z' });
  await pushAsPreviousApp({
    ...noChanges,
    exercises: [{ ...row, updated_at: '2026-01-03T00:00:00.000Z' }],
  });
  expect(await readTechnique()).toEqual([technique]);
  const [{ reply }] = await runAsUser(
    users.owner,
    'SELECT gym.pull_changes_v9(previous_cursor => 0) AS reply',
  );
  expect(reply).toMatchObject({
    exercises: [{ ...row, ...serverDates, updated_at: '2026-01-02T00:00:00+00:00' }],
    workout_incidents: [{ id: incident.id }],
  });
  expect((reply as Download).exercises[0]).not.toHaveProperty('instructions');
});

it('keeps the newest position of an exercise and ignores an older one', async () => {
  await pushChanges(users.owner, changes);
  const { cursor } = await pullChanges(users.owner, 0);

  await pushPosition({ position: 3, updated_at: '2026-01-03T00:00:00.000Z' });
  await pushPosition({ position: 2, updated_at: '2026-01-02T00:00:00.000Z' });

  const { routine_exercises: movedExercises } = await pullChanges(users.owner, cursor);
  expect(movedExercises).toEqual([
    {
      ...routineExercise,
      ...serverDates,
      position: 3,
      updated_at: '2026-01-03T00:00:00+00:00',
    },
  ]);
});

it('accepts changes from the app from before the order, without moving the exercise', async () => {
  const pushAsPreviousApp = (batch: Changes) =>
    runAsUser(users.owner, 'SELECT gym.push_changes_v10(changes => $1)', [JSON.stringify(batch)]);
  await pushAsPreviousApp(changesWithIncident);
  await pushPosition({ position: 3, updated_at: '2026-01-02T00:00:00.000Z' });

  await pushAsPreviousApp({
    ...noChanges,
    routine_exercises: [
      { ...routineExercise, rest_seconds: 90, updated_at: '2026-01-03T00:00:00.000Z' },
    ],
  });

  const { routine_exercises: savedExercises, workouts } = await pullChanges(users.owner, 0);
  expect(savedExercises).toEqual([
    {
      ...routineExercise,
      ...serverDates,
      position: 3,
      rest_seconds: 90,
      updated_at: '2026-01-03T00:00:00+00:00',
    },
  ]);
  expect(workouts).toHaveLength(1);
});

it('does not return the changes of another user', async () => {
  await pushChanges(users.owner, changes);

  expect(await pullChanges(users.stranger, 0)).toEqual({ ...noChanges, cursor: 0 });

  const strangerRoutine = { ...routine, id: '10000000-0000-4000-8000-00000000000a' };
  await pushChanges(users.stranger, { ...noChanges, routines: [strangerRoutine] });
  const { cursor, routines } = await pullChanges(users.stranger, 0);
  expect(routines.map(({ id }) => id)).toEqual([strangerRoutine.id]);
  const { cursor: ownerCursor, ...ownerRows } = await pullChanges(users.owner, 0);
  expect(ownerCursor).toBeLessThan(cursor);
  expect(ownerRows.routines.map(({ id }) => id)).toEqual([routine.id]);
});

it.each([
  {
    row: 'routine',
    table: 'routines',
    savedRow: routine,
    repeatedEdit: { name: 'Rutina vieja' },
    laterEdit: { name: 'Rutina nueva' },
  },
  {
    row: 'technique',
    table: 'exercises',
    savedRow: exercise,
    repeatedEdit: { notes: 'Viejas' },
    laterEdit: { notes: 'Nuevas' },
  },
  {
    row: 'exercise of a routine',
    table: 'routine_exercises',
    savedRow: routineExercise,
    repeatedEdit: { position: 2, rest_seconds: 60 },
    laterEdit: { position: 3, rest_seconds: 90 },
  },
  {
    row: 'planned set',
    table: 'planned_sets',
    savedRow: firstSet,
    repeatedEdit: { reps: 8 },
    laterEdit: { reps: 6 },
  },
])(
  'keeps a later edit when a change with a future date is sent again ($row)',
  async ({ table, savedRow, repeatedEdit, laterEdit }) => {
    await pushChanges(users.owner, changes);
    const changeFromPhoneAhead = {
      ...noChanges,
      [table]: [{ ...savedRow, ...repeatedEdit, updated_at: '2100-01-01T00:00:00.000Z' }],
    };
    await pushChanges(users.owner, changeFromPhoneAhead);
    await pushChanges(users.owner, {
      ...noChanges,
      [table]: [{ ...savedRow, ...laterEdit, updated_at: await readLaterDate() }],
    });
    await runSql('SELECT pg_sleep(0.01)');

    await pushChanges(users.owner, changeFromPhoneAhead);

    expect(await runSql(`SELECT * FROM gym.${table} WHERE id = '${savedRow.id}'`)).toEqual([
      expect.objectContaining(laterEdit),
    ]);
  },
);

it('keeps it also when the future date has already passed', async () => {
  await pushChanges(users.owner, changes);
  const [{ date }] = await runSql("SELECT now() + interval '1 second' AS date");
  const changeFromPhoneAhead = {
    ...noChanges,
    planned_sets: [{ ...firstSet, reps: 8, updated_at: (date as Date).toISOString() }],
  };
  await pushChanges(users.owner, changeFromPhoneAhead);
  await pushChanges(users.owner, {
    ...noChanges,
    planned_sets: [{ ...firstSet, reps: 6, updated_at: await readLaterDate() }],
  });
  await runSql('SELECT pg_sleep(1.1)');

  await pushChanges(users.owner, changeFromPhoneAhead);

  const readReps = `SELECT reps FROM gym.planned_sets WHERE id = '${firstSet.id}'`;
  expect(await runSql(readReps)).toEqual([{ reps: 6 }]);
});

it('keeps a later correction when one with a future date is sent again', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  const correctionFromPhoneAhead = {
    ...noChanges,
    workout_sets: [correct(completedSet, { reps: 7 }, '2100-01-01T00:00:00.000Z')],
  };
  await pushChanges(users.owner, correctionFromPhoneAhead);
  await pushChanges(users.owner, {
    ...noChanges,
    workout_sets: [correct(completedSet, { reps: 9 }, await readLaterDate())],
  });
  await runSql('SELECT pg_sleep(0.01)');

  await pushChanges(users.owner, correctionFromPhoneAhead);

  const readReps = `SELECT reps FROM gym.workout_sets WHERE id = '${completedSet.id}'`;
  expect(await runSql(readReps)).toEqual([{ reps: 9 }]);
});

it('accepts a new edit from the phone with its clock ahead', async () => {
  await pushChanges(users.owner, changes);
  await pushPosition({ position: 2, updated_at: '2100-01-01T00:00:00.000Z' });
  await pushPosition({ position: 3, updated_at: await readLaterDate() });
  await runSql('SELECT pg_sleep(0.01)');

  await pushPosition({ position: 4, updated_at: '2100-01-01T00:01:00.000Z' });

  expect(await runSql('SELECT position FROM gym.routine_exercises')).toEqual([{ position: 4 }]);
});

it('does not let a user read or add limited dates of another', async () => {
  await pushChanges(users.owner, changes);
  await pushPosition({ position: 2, updated_at: '2100-01-01T00:00:00.000Z' });
  const readRows = 'SELECT row_id FROM gym.limited_dates';
  const ownerRows = [{ row_id: routineExercise.id }];
  expect(await runAsUser(users.owner, readRows)).toEqual(ownerRows);

  expect(await runAsUser(users.stranger, readRows)).toEqual([]);
  await expect(
    runAsUser(
      users.stranger,
      `INSERT INTO gym.limited_dates (user_id, row_id, sent_date, given_date)
       VALUES ('${users.owner}', '${routine.id}', '2100-01-01', '2000-01-01')`,
    ),
  ).rejects.toThrow('row-level security');
  expect(await runSql(readRows)).toEqual(ownerRows);
});

it.each([
  {
    row: 'routine',
    table: 'routines',
    savedRow: routine,
    offlineEdit: { name: 'Rutina vieja' },
    laterEdit: { name: 'Rutina nueva' },
  },
  {
    row: 'technique',
    table: 'exercises',
    savedRow: exercise,
    offlineEdit: { notes: 'Viejas' },
    laterEdit: { notes: 'Nuevas' },
  },
  {
    row: 'exercise of a routine',
    table: 'routine_exercises',
    savedRow: routineExercise,
    offlineEdit: { position: 2, rest_seconds: 60 },
    laterEdit: { position: 3, rest_seconds: 90 },
  },
  {
    row: 'planned set',
    table: 'planned_sets',
    savedRow: firstSet,
    offlineEdit: { reps: 8 },
    laterEdit: { reps: 6 },
  },
  {
    row: 'correction',
    table: 'workout_sets',
    savedRow: completedSet,
    offlineEdit: { reps: 7 },
    laterEdit: { reps: 9 },
  },
])(
  'keeps a later edit over an offline one from a phone ahead ($row)',
  async ({ table, savedRow, offlineEdit, laterEdit }) => {
    const edit = (change: object, date: string) => ({
      ...noChanges,
      [table]: [
        {
          ...savedRow,
          ...change,
          updated_at: date,
          ...(table === 'workout_sets' && { corrected_at: date }),
        },
      ],
    });
    await pushChanges(users.owner, changesWithWorkout);
    await pushChanges(users.owner, edit(laterEdit, dateFromNow(-10 * MINUTE)));

    await pushFromPhoneAhead(edit(offlineEdit, dateFromNow(-20 * MINUTE + HOUR)));

    expect(await runSql(`SELECT * FROM gym.${table} WHERE id = '${savedRow.id}'`)).toEqual([
      expect.objectContaining(laterEdit),
    ]);
  },
);

it('corrects an offline date that is no longer in the future', async () => {
  await pushChanges(users.owner, changes);
  await pushChanges(users.owner, editSet(6, dateFromNow(-80 * MINUTE)));

  // Made 90 minutes ago, with the clock one hour ahead.
  await pushFromPhoneAhead(editSet(8, dateFromNow(-30 * MINUTE)));

  expect(await readReps()).toBe(6);
});

it('keeps the edit of the phone ahead when it is the newest', async () => {
  await pushChanges(users.owner, changes);
  await pushChanges(users.owner, editSet(6, dateFromNow(-20 * MINUTE)));

  await pushFromPhoneAhead(editSet(8, dateFromNow(-10 * MINUTE + HOUR)));

  expect(await readReps()).toBe(8);
});

it('keeps a deletion from the phone ahead', async () => {
  await pushChanges(users.owner, changesWithWorkout);
  const laterDate = dateFromNow(-10 * MINUTE);
  await pushChanges(users.owner, {
    ...editSet(6, laterDate),
    workout_sets: [correct(completedSet, { reps: 9 }, laterDate)],
  });

  const deletionDate = dateFromNow(-20 * MINUTE + HOUR);
  const deletion = { updated_at: deletionDate, deleted_at: deletionDate };
  await pushFromPhoneAhead({
    ...noChanges,
    routines: [{ ...routine, ...deletion }],
    routine_exercises: [{ ...routineExercise, ...deletion }],
    planned_sets: [{ ...firstSet, ...deletion }],
    workouts: [{ ...workout, ...deletion }],
  });
  await pushChanges(users.owner, editSet(7, dateFromNow(0)));

  for (const table of ['routines', 'routine_exercises', 'planned_sets', 'workouts']) {
    const deletedRows = `SELECT id FROM gym.${table} WHERE deleted_at < now() - interval '19 minutes'`;
    expect(await runSql(deletedRows)).toHaveLength(1);
  }
});

// With 65 seconds, the slow upload makes the clock look less than a minute ahead.
it.each([{ clockLead: HOUR }, { clockLead: 65 * SECOND }])(
  'keeps the second edit when the first upload was slower ($clockLead ms ahead)',
  async ({ clockLead }) => {
    await pushChanges(users.owner, changes);
    const firstEdit = editSet(8, dateFromNow(-15 * SECOND + clockLead));
    const secondEdit = editSet(6, dateFromNow(-12 * SECOND + clockLead));

    await pushFromPhoneAhead(firstEdit, { clockLead, delay: 10 * SECOND });
    await pushFromPhoneAhead(secondEdit, { clockLead });

    expect(await readReps()).toBe(6);
  },
);

it('keeps the second edit when both uploads arrive at the same time', async () => {
  await pushChanges(users.owner, changes);
  const clockLead = 65 * SECOND;
  const firstEdit = editSet(8, dateFromNow(-15 * SECOND + clockLead));
  const secondEdit = editSet(6, dateFromNow(-12 * SECOND + clockLead));

  // In one transaction, so the time of the server is the same in both.
  await runAsUser(
    users.owner,
    `SELECT
      gym.push_changes_v12(changes => $1, phone_time => $2),
      gym.push_changes_v12(changes => $3, phone_time => $4)`,
    [
      JSON.stringify(firstEdit),
      dateFromNow(clockLead - 10 * SECOND),
      JSON.stringify(secondEdit),
      dateFromNow(clockLead),
    ],
  );

  expect(await readReps()).toBe(6);
});

it('keeps the second edit when the first upload arrives after it', async () => {
  await pushChanges(users.owner, changes);

  await pushFromPhoneAhead(editSet(6, dateFromNow(-27 * SECOND + HOUR)));
  await pushFromPhoneAhead(editSet(8, dateFromNow(-30 * SECOND + HOUR)), { delay: 20 * SECOND });

  expect(await readReps()).toBe(6);
});

it('gives the same date to an edit sent again', async () => {
  await pushChanges(users.owner, changes);
  const offlineEdit = editSet(8, dateFromNow(-60 * SECOND + HOUR));
  await pushFromPhoneAhead(offlineEdit);
  await pushChanges(users.owner, editSet(6, dateFromNow(-55 * SECOND)));

  await pushFromPhoneAhead(offlineEdit, { delay: 10 * SECOND });

  expect(await readReps()).toBe(6);
});

it.each([{ clockLead: 2 * SECOND }, { clockLead: 5 * MINUTE }])(
  'keeps the next edit after the clock is moved back before the upload ($clockLead ms ahead)',
  async ({ clockLead }) => {
    await pushChanges(users.owner, changes);
    await pushFromPhoneAhead(editSet(8, dateFromNow(HOUR)), { clockLead });
    await runSql('SELECT pg_sleep(0.01)');

    // The phone already downloaded the right date of the first edit, so it uses its new clock.
    await pushFromPhoneAhead(editSet(6, dateFromNow(clockLead)), { clockLead });

    expect(await readReps()).toBe(6);
  },
);

it.each([{ clockLead: 2 * SECOND }, { clockLead: 5 * MINUTE }])(
  'keeps the next edit also when the phone did not download the first one ($clockLead ms ahead)',
  async ({ clockLead }) => {
    await pushChanges(users.owner, changes);
    const firstDate = dateFromNow(HOUR);
    await pushFromPhoneAhead(editSet(8, firstDate), { clockLead });
    await runSql('SELECT pg_sleep(0.01)');

    // The app dates an edit after the one it replaces, even if the clock was moved back.
    const nextDate = new Date(Date.parse(firstDate) + 1).toISOString();
    await pushFromPhoneAhead(editSet(6, nextDate), { clockLead });

    expect(await readReps()).toBe(6);
  },
);

it('keeps the later edit of another phone when both are less than a minute ahead', async () => {
  await pushChanges(users.owner, changes);
  await pushFromPhoneAhead(editSet(8, dateFromNow(50 * SECOND)), { clockLead: 50 * SECOND });
  await runSql('SELECT pg_sleep(0.01)');

  await pushFromPhoneAhead(editSet(6, dateFromNow(2 * SECOND)), { clockLead: 2 * SECOND });

  expect(await readReps()).toBe(6);
});

it('does not correct a clock less than a minute ahead', async () => {
  await pushChanges(users.owner, changes);
  await pushChanges(users.owner, editSet(6, dateFromNow(-20 * MINUTE)));
  const offlineDate = dateFromNow(-20 * MINUTE + 20 * SECOND);

  // Corrected, it would be older than the other edit.
  await pushFromPhoneAhead(editSet(8, offlineDate), { clockLead: 50 * SECOND });

  expect(
    await runSql(`SELECT reps, updated_at FROM gym.planned_sets WHERE id = '${firstSet.id}'`),
  ).toEqual([{ reps: 8, updated_at: new Date(offlineDate) }]);
});

it('still accepts changes from the previous app, which does not send its time', async () => {
  const pushAsPreviousApp = (batch: Changes) =>
    runAsUser(users.owner, 'SELECT gym.push_changes_v11(changes => $1)', [JSON.stringify(batch)]);
  await pushAsPreviousApp(changesWithIncident);
  const futureEdit = editSet(8, dateFromNow(HOUR));
  await pushAsPreviousApp(futureEdit);
  expect(await readReps()).toBe(8);
  await pushChanges(users.owner, editSet(6, await readLaterDate()));
  await runSql('SELECT pg_sleep(0.01)');

  await pushAsPreviousApp(futureEdit);

  expect(await readReps()).toBe(6);
  expect((await pullChanges(users.owner, 0)).workouts).toHaveLength(1);
});

function pushPosition(change: object) {
  return pushChanges(users.owner, {
    ...noChanges,
    routine_exercises: [{ ...routineExercise, ...change }],
  });
}

function pushTechnique(change: object) {
  return pushChanges(users.owner, { ...noChanges, exercises: [{ ...exercise, ...change }] });
}

function readTechnique() {
  return runSql('SELECT instructions, video_url, notes FROM gym.exercises');
}

function readTimes() {
  return runSql(`
    SELECT planned_sets.duration_seconds AS planned, workout_sets.duration_seconds AS done,
      planned_sets.deleted_at IS NOT NULL AS is_deleted
    FROM gym.planned_sets JOIN gym.workout_sets ON workout_sets.id = '${loggedTime.id}'
  `);
}

function readMarks() {
  return runSql(`
    SELECT is_to_failure, reps, deleted_at IS NOT NULL AS is_deleted
    FROM gym.planned_sets ORDER BY position
  `);
}

/** As the app from before the sets to failure writes it. */
function withoutMark({ is_to_failure: _isToFailure, ...set }: { is_to_failure: boolean }) {
  return set;
}

/** As the apps from before timed exercises write and read it. */
function withoutTypes(row: object) {
  const newColumns = [
    'type',
    'duration_seconds',
    'planned_duration_seconds',
    'is_to_failure',
    ...Object.keys(technique),
  ];
  return Object.fromEntries(Object.entries(row).filter(([column]) => !newColumns.includes(column)));
}

/** An edit of the first set. */
function editSet(reps: number, date: string) {
  return { ...noChanges, planned_sets: [{ ...firstSet, reps, updated_at: date }] };
}

async function readReps() {
  const [{ reps }] = await runSql(`SELECT reps FROM gym.planned_sets WHERE id = '${firstSet.id}'`);
  return reps;
}

/** The time of the server, after everything it already saved: its clock counts milliseconds. */
async function readLaterDate() {
  await runSql('SELECT pg_sleep(0.01)');
  const [{ date }] = await runSql('SELECT now() AS date');
  return (date as Date).toISOString();
}

function correct(set: object, result: object, date: string) {
  return { ...set, ...result, updated_at: date, corrected_at: date };
}

function pushChanges(userId: string, batch: Changes, phoneTime = dateFromNow(0)) {
  return runAsUser(userId, 'SELECT gym.push_changes_v12(changes => $1, phone_time => $2)', [
    JSON.stringify(batch),
    phoneTime,
  ]);
}

/** `delay` is how long the upload takes to arrive. */
function pushFromPhoneAhead(batch: Changes, { clockLead = HOUR, delay = 0 } = {}) {
  return pushChanges(users.owner, batch, dateFromNow(clockLead - delay));
}

/** With the clock of the server, which is the one of this computer. */
function dateFromNow(milliseconds: number) {
  return new Date(Date.now() + milliseconds).toISOString();
}

function pushRest(change: object) {
  return pushChanges(users.owner, {
    ...changes,
    routine_exercises: [{ ...routineExercise, ...change }],
  });
}

function readRest() {
  return runSql(
    'SELECT rest_seconds, deleted_at IS NOT NULL AS is_deleted FROM gym.routine_exercises',
  );
}

function pushChangesOfPreviousApp(batch: Changes) {
  return runAsUser(users.owner, 'SELECT gym.push_changes_v4(changes => $1)', [
    JSON.stringify(batch),
  ]);
}

function pushChangesWithUnitPerExercise(userId: string, batch: Changes) {
  return runAsUser(userId, 'SELECT gym.push_changes_v2(changes => $1)', [JSON.stringify(batch)]);
}

type Download = typeof changesWithIncident & { cursor: number };

async function pullChanges(userId: string, previousCursor: number) {
  const [{ reply }] = await runAsUser(
    userId,
    'SELECT gym.pull_changes_v10(previous_cursor => $1) AS reply',
    [previousCursor],
  );
  return reply as Download;
}

function listIds({ routines, exercises, routine_exercises, planned_sets }: Download) {
  const tables = { routines, exercises, routine_exercises, planned_sets };
  return Object.fromEntries(
    Object.entries(tables).map(([table, rows]) => [table, rows.map(({ id }) => id).sort()]),
  );
}
