import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import { runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import {
  delayDownloads,
  lastDownload,
  loseConnection,
  refuseDownloads,
  serverExercises,
  serverPlannedSets,
  serverRoutineExercises,
  serverRoutines,
  startSupabaseServer,
} from '../test-support/supabase-server';

const firstDate = '2026-01-01T00:00:00.000Z';
const laterDate = '2026-01-02T00:00:00.000Z';

const noChanges = { routines: [], exercises: [], routine_exercises: [], planned_sets: [] };

const backedUpRoutine = {
  id: '1',
  name: 'Rutina A',
  is_available: true,
  created_at: firstDate,
  updated_at: firstDate,
  deleted_at: null,
};

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('shows changes made elsewhere when opening the app', async () => {
  await openAppWithTwoRoutines();
  await screen.unmount();

  changeRoutinesElsewhere();
  await renderRouter('./app', { initialUrl: '/' });

  await expectRoutinesChangedElsewhere();
});

it('shows changes made elsewhere when returning to the app', async () => {
  await openAppWithTwoRoutines();

  changeRoutinesElsewhere();
  await act(async () => leaveAndReturnToApp());

  await expectRoutinesChangedElsewhere();
});

it('shows changes made elsewhere when the connection returns', async () => {
  await openAppWithTwoRoutines();
  const recoverConnection = await goOffline();

  changeRoutinesElsewhere();
  await recoverConnection();

  await expectRoutinesChangedElsewhere();
});

it('downloads only what changed since the last time', async () => {
  backUpExercise();
  await openAppWithRoutine();
  expect(lastDownload()).toEqual({
    routines: [expect.objectContaining({ id: '1' })],
    exercises: [expect.objectContaining({ id: '2' })],
    routine_exercises: [expect.objectContaining({ id: '3' })],
    planned_sets: [expect.objectContaining({ id: '4' })],
  });

  Object.assign(serverPlannedSets[0], { reps: 8, updated_at: laterDate });
  await returnToApp();

  expect(lastDownload()).toEqual({
    ...noChanges,
    planned_sets: [expect.objectContaining({ id: '4', reps: 8 })],
  });
  await returnToApp();
  expect(lastDownload()).toEqual(noChanges);
});

it('downloads everything once when updating from the previous version', async () => {
  await openAppWithTwoRoutines();
  await screen.unmount();
  runOnDatabase(`
    ALTER TABLE recoveries DROP COLUMN last_server_seq;
    PRAGMA user_version = 7;
  `);
  // The previous version never downloaded these changes, although it says it recovered its data.
  changeRoutinesElsewhere();

  await renderRouter('./app', { initialUrl: '/' });

  await expectRoutinesChangedElsewhere();
  expect(lastDownload().routines).toHaveLength(3);
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await expectRoutinesChangedElsewhere();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(lastDownload()).toEqual(noChanges);
});

it('keeps the cursor when saving a download fails halfway', async () => {
  await openAppWithRoutine();
  Object.assign(serverRoutines[0], { name: 'Rutina de pierna', updated_at: laterDate });
  backUpExercise();
  runOnDatabase(`
    CREATE TRIGGER interrupt_download BEFORE INSERT ON planned_sets
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await returnToApp();
  expect(screen.getByText('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();

  runOnDatabase('DROP TRIGGER interrupt_download');
  await returnToApp();
  await openEditor('Rutina de pierna');
  expect(await screen.findByText('Press de banca')).toBeOnTheScreen();
  expect(screen.getByText('1 serie')).toBeOnTheScreen();
});

it('uploads pending changes when the download fails', async () => {
  await openAppWithRoutine();
  const recoverConnection = await goOffline();
  await renameRoutine('Rutina A', 'Rutina de pierna');
  await screen.findByText('Rutina de pierna');

  await recoverConnection({ beforeReturning: refuseDownloads });

  await waitFor(() => expect(serverRoutines[0]).toMatchObject({ name: 'Rutina de pierna' }));
  await waitFor(() =>
    expect(screen.queryByText('Hay cambios sin sincronizar.')).not.toBeOnTheScreen(),
  );
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();
});

it('keeps a newer pending edit over an older one from another device', async () => {
  await openAppWithRoutine();
  Object.assign(serverRoutines[0], { name: 'Rutina vieja', updated_at: laterDate });

  // The edit is saved after the server read what it sends, and before it arrives.
  const deliverDownloads = delayDownloads();
  await returnToApp();
  await renameRoutine('Rutina A', 'Rutina de pierna');
  await screen.findByText('Rutina de pierna');
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  await act(async () => deliverDownloads());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(screen.getByText('Rutina de pierna')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina vieja')).not.toBeOnTheScreen();
  expect(serverRoutines[0]).toMatchObject({ name: 'Rutina de pierna' });
});

it('replaces a pending edit with a newer one from another device', async () => {
  await openAppWithTwoRoutines();
  const recoverConnection = await goOffline();
  await renameRoutine('Rutina A', 'Rutina de pecho');
  await screen.findByText('Rutina de pecho');
  await renameRoutine('Rutina B', 'Rutina de espalda');
  await screen.findByText('Rutina de espalda');
  const [routineB, routineA] = serverRoutines;
  const newestDate = new Date(Date.now() + 60_000).toISOString();
  Object.assign(routineA, { name: 'Rutina de pierna', updated_at: newestDate });
  // Older than the edit, but a deletion always wins.
  Object.assign(routineB, { updated_at: laterDate, deleted_at: laterDate });

  await recoverConnection();

  expect(await screen.findByText('Rutina de pierna')).toBeOnTheScreen();
  await waitFor(() => expect(screen.queryByText('Rutina de espalda')).not.toBeOnTheScreen());
  expect(screen.queryByText('Rutina de pecho')).not.toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(routineA).toMatchObject({ name: 'Rutina de pierna', deleted_at: null });
  expect(routineB).toMatchObject({ name: 'Rutina B', deleted_at: laterDate });
});

it('takes the version of the server when the clock of the phone was ahead', async () => {
  await openAppWithRoutine();
  const rightTime = Date.now();
  jest.setSystemTime(rightTime + 24 * 3_600_000);
  await renameRoutine('Rutina A', 'Rutina de pecho');
  await waitFor(() => expect(serverRoutines[0]).toMatchObject({ name: 'Rutina de pecho' }));
  await screen.findByText('Rutina de pecho');
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  jest.setSystemTime(rightTime + 60_000);
  const editDate = new Date(rightTime + 30_000).toISOString();
  Object.assign(serverRoutines[0], { name: 'Rutina de pierna', updated_at: editDate });
  await returnToApp();

  expect(await screen.findByText('Rutina de pierna')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina de pecho')).not.toBeOnTheScreen();
});

it('updates an open routine and keeps the name being written', async () => {
  await openAppWithRoutine();
  await openEditor('Rutina A');
  const [routine] = serverRoutines;
  Object.assign(routine, { name: 'Rutina de pecho', updated_at: laterDate });
  await returnToApp();
  expect(screen.getByLabelText('Nombre')).toHaveDisplayValue('Rutina de pecho');

  await fireEvent.changeText(screen.getByLabelText('Nombre'), '');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  await screen.findByText('Escribe un nombre para la rutina.');
  const newestDate = '2026-01-03T00:00:00.000Z';
  Object.assign(routine, {
    name: 'Rutina de espalda',
    is_available: false,
    updated_at: newestDate,
  });
  backUpExercise();
  await returnToApp();

  expect(screen.getByLabelText('Nombre')).toHaveDisplayValue('');
  expect(screen.getByText('Escribe un nombre para la rutina.')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Rutina de pierna');
  await waitFor(() =>
    expect(screen.queryByText('Escribe un nombre para la rutina.')).not.toBeOnTheScreen(),
  );
  expect(availability()).toHaveProp('value', false);
  expect(screen.getByText('Press de banca')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  await screen.findByRole('header', { name: 'Tus rutinas' });
  await waitFor(() =>
    expect(routine).toMatchObject({ name: 'Rutina de pierna', is_available: false }),
  );
});

/** The app already recovered its data, so what it shows later comes from the next downloads. */
async function openAppWithRoutine() {
  serverRoutines.push({ ...backedUpRoutine });
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
}

async function openAppWithTwoRoutines() {
  serverRoutines.push({ ...backedUpRoutine, id: '2', name: 'Rutina B' });
  await openAppWithRoutine();
  expect(screen.getByText('Rutina B')).toBeOnTheScreen();
}

/** Edits one routine, deletes the other and creates a third one. */
function changeRoutinesElsewhere() {
  const [routineB, routineA] = serverRoutines;
  Object.assign(routineA, { name: 'Rutina de pierna', updated_at: laterDate });
  Object.assign(routineB, { updated_at: laterDate, deleted_at: laterDate });
  serverRoutines.push({ ...backedUpRoutine, id: '3', name: 'Rutina C', created_at: laterDate });
}

async function expectRoutinesChangedElsewhere() {
  expect(await screen.findByText('Rutina de pierna')).toBeOnTheScreen();
  expect(await screen.findByText('Rutina C')).toBeOnTheScreen();
  await waitFor(() => expect(screen.queryByText('Rutina B')).not.toBeOnTheScreen());
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();
}

/** Leaves one exercise with one set in the backup of the first routine. */
function backUpExercise() {
  const dates = { created_at: firstDate, updated_at: firstDate, deleted_at: null };
  serverExercises.push({
    id: '2',
    name: 'Press de banca',
    created_at: firstDate,
    updated_at: firstDate,
  });
  serverRoutineExercises.push({
    id: '3',
    routine_id: '1',
    exercise_id: '2',
    position: 1,
    weight_unit: 'kg',
    ...dates,
  });
  serverPlannedSets.push({
    id: '4',
    routine_exercise_id: '3',
    position: 1,
    reps: 12,
    weight: 20,
    ...dates,
  });
}

/** Also waits until the download ends. */
async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

/** Turns on airplane mode, until the returned function is called. */
async function goOffline() {
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());

  return async ({ beforeReturning = () => {} } = {}) => {
    recoverRequests();
    beforeReturning();
    await act(async () => reconnectNetwork());
  };
}

async function openEditor(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: `Editar ${name}` }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await screen.findByDisplayValue(name);
}

async function renameRoutine(name: string, newName: string) {
  await openEditor(name);
  await fireEvent.changeText(screen.getByLabelText('Nombre'), newName);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
}

function availability() {
  return screen.getByRole('switch', { name: 'Disponible para entrenar' });
}
