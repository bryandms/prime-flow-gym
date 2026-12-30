import {
  runAsUser,
  runSql,
  startPostgres,
  stopPostgres,
  users,
} from '../test-support/local-postgres';

const routine = {
  id: '00000000-0000-4000-8000-00000000000a',
  name: 'Rutina A',
  is_available: true,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  deleted_at: null,
};
const otherRoutine = { ...routine, id: '00000000-0000-4000-8000-00000000000b', name: 'Rutina B' };

type Routine = Omit<typeof routine, 'deleted_at'> & { deleted_at: string | null };

beforeAll(startPostgres, 60_000);
afterAll(stopPostgres);
beforeEach(() => runSql('TRUNCATE gym.routines CASCADE'));

it('keeps the newest version of a routine', async () => {
  const newest = { ...routine, name: 'Rutina nueva', updated_at: '2026-01-03T00:00:00.000Z' };
  const older = { ...routine, name: 'Rutina vieja', updated_at: '2026-01-02T00:00:00.000Z' };

  await pushRoutines(users.owner, [routine]);
  await pushRoutines(users.owner, [{ ...newest, is_available: false }]);
  await pushRoutines(users.owner, [older]);

  expect(await runSql('SELECT name, is_available FROM gym.routines')).toEqual([
    { name: 'Rutina nueva', is_available: false },
  ]);
});

it('applies a repeated batch only once', async () => {
  await pushRoutines(users.owner, [routine, otherRoutine]);
  await pushRoutines(users.owner, [routine, otherRoutine]);

  expect(await runSql('SELECT name FROM gym.routines ORDER BY name')).toEqual([
    { name: 'Rutina A' },
    { name: 'Rutina B' },
  ]);
});

it('limits future dates to the server time', async () => {
  const future = '2100-01-01T00:00:00.000Z';

  await pushRoutines(users.owner, [
    { ...routine, updated_at: future },
    { ...otherRoutine, updated_at: future, deleted_at: future },
  ]);

  expect(
    await runSql(`
      SELECT name, updated_at <= now() AS is_update_limited, deleted_at <= now() AS is_deletion_limited
      FROM gym.routines ORDER BY name
    `),
  ).toEqual([
    { name: 'Rutina A', is_update_limited: true, is_deletion_limited: null },
    { name: 'Rutina B', is_update_limited: true, is_deletion_limited: true },
  ]);
});

it('does not let a user read or change routines of another', async () => {
  await pushRoutines(users.owner, [routine]);
  const change = { ...routine, name: 'Rutina ajena', updated_at: '2026-01-02T00:00:00.000Z' };

  expect(await runAsUser(users.stranger, 'SELECT name FROM gym.routines')).toEqual([]);
  await expect(pushRoutines(users.stranger, [change])).rejects.toThrow('row-level security');
  await runAsUser(users.stranger, "UPDATE gym.routines SET name = 'Rutina ajena'");

  expect(await runAsUser(users.owner, 'SELECT name FROM gym.routines')).toEqual([
    { name: 'Rutina A' },
  ]);
});

it('keeps a routine deleted when a newer edit arrives', async () => {
  const edit = { ...routine, name: 'Rutina editada' };

  await pushRoutines(users.owner, [{ ...edit, updated_at: '2026-01-03T00:00:00.000Z' }]);
  await pushRoutines(users.owner, [
    {
      ...routine,
      updated_at: '2026-01-02T00:00:00.000Z',
      deleted_at: '2026-01-02T00:00:00.000Z',
    },
  ]);
  await pushRoutines(users.owner, [{ ...edit, updated_at: '2026-01-04T00:00:00.000Z' }]);

  expect(
    await runSql('SELECT name, deleted_at IS NOT NULL AS is_deleted FROM gym.routines'),
  ).toEqual([{ name: 'Rutina A', is_deleted: true }]);
});

function pushRoutines(userId: string, changes: Routine[]) {
  return runAsUser(userId, 'SELECT gym.push_routines(changes => $1)', [JSON.stringify(changes)]);
}
