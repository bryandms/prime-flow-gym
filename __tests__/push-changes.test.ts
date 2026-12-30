import {
  runAsUser,
  runSql,
  startPostgres,
  stopPostgres,
  users,
} from '../test-support/local-postgres';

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
const exercise = { id: '00000000-0000-4000-8000-00000000000b', name: 'Press de banca', ...dates };
const routineExercise = {
  id: '00000000-0000-4000-8000-00000000000c',
  routine_id: routine.id,
  exercise_id: exercise.id,
  position: 1,
  weight_unit: 'lb',
  ...dates,
};
const firstSet = {
  id: '00000000-0000-4000-8000-00000000000d',
  routine_exercise_id: routineExercise.id,
  position: 1,
  reps: 12,
  weight: 22.5,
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

type Changes = { [Table in keyof typeof changes]: object[] };

beforeAll(startPostgres, 60_000);
afterAll(stopPostgres);
beforeEach(() => runSql('TRUNCATE gym.routines, gym.exercises CASCADE'));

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
    await runSql(
      'SELECT id, routine_id, exercise_id, position, weight_unit FROM gym.routine_exercises',
    ),
  ).toEqual([
    {
      id: routineExercise.id,
      routine_id: routine.id,
      exercise_id: exercise.id,
      position: 1,
      weight_unit: 'lb',
    },
  ]);
  expect(
    await runSql(
      `SELECT id, routine_exercise_id, position, reps, weight::float
       FROM gym.planned_sets ORDER BY position`,
    ),
  ).toEqual([
    {
      id: firstSet.id,
      routine_exercise_id: routineExercise.id,
      position: 1,
      reps: 12,
      weight: 22.5,
    },
    {
      id: secondSet.id,
      routine_exercise_id: routineExercise.id,
      position: 2,
      reps: 10,
      weight: null,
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

  const replies = await runAsUser(users.owner, 'SELECT gym.pull_changes() AS reply');

  // One value in one row, which the row limit of Supabase cannot cut.
  expect(replies).toHaveLength(1);
  const { reply } = replies[0] as { reply: typeof changes };
  const serverDates = {
    created_at: '2026-01-01T00:00:00+00:00',
    updated_at: '2026-01-01T00:00:00+00:00',
  };
  expect(reply).toEqual({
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

function pushChanges(userId: string, batch: Changes) {
  return runAsUser(userId, 'SELECT gym.push_changes(changes => $1)', [JSON.stringify(batch)]);
}
