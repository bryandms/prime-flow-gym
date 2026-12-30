import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import { runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import {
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
