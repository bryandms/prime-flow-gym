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

function pushChanges(userId: string, batch: Changes) {
  return runAsUser(userId, 'SELECT gym.push_changes(changes => $1)', [JSON.stringify(batch)]);
}
