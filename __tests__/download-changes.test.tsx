import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import { runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { returnToVersionWithoutRest } from '../test-support/previous-versions';
import { startSignedIn, startWithRejectedSession } from '../test-support/secure-store';
import {
  account,
  countDownloads,
  delayDownloads,
  holdNextDownload,
  lastDownload,
  lastUpload,
  listUploads,
  loseConnection,
  loseReplies,
  movePhoneClockAhead,
  readServerDate,
  refuseDownloads,
  serverExercises,
  serverPlannedSets,
  serverRoutineExercises,
  serverRoutines,
  startSupabaseServer,
} from '../test-support/supabase-server';

const firstDate = '2026-01-01T00:00:00.000Z';
const laterDate = '2026-01-02T00:00:00.000Z';

const DELETED_ROUTINE = 'Esta rutina se eliminó en otro dispositivo.';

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
    ...noChanges,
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
  returnToVersionWithoutRest();
  runOnDatabase(`
    DROP TABLE workout_sets;
    DROP TABLE workout_exercises;
    DROP TABLE workouts;
    ALTER TABLE routine_exercises ADD COLUMN weight_unit TEXT NOT NULL DEFAULT 'kg';
    ALTER TABLE planned_sets DROP COLUMN weight_unit;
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

it('shows the later edit of another device after sending an old one again', async () => {
  await openAppWithEditReplacedElsewhere();

  await returnToApp();
  expect(serverRoutines[0]).toMatchObject({ name: 'Rutina de pierna' });
  await returnToApp();

  expect(screen.getByText('Rutina de pierna')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina de pecho')).not.toBeOnTheScreen();
});

it('shows the later edit of another device after editing offline with the clock ahead', async () => {
  await openAppWithRoutine();
  movePhoneClockAhead(3_600_000);
  const recoverConnection = await goOffline();
  await renameRoutine('Rutina A', 'Rutina de pecho');
  await screen.findByText('Rutina de pecho');
  await act(async () => jest.advanceTimersByTimeAsync(60_000));
  Object.assign(serverRoutines[0], { name: 'Rutina de pierna', updated_at: readServerDate() });
  await act(async () => jest.advanceTimersByTimeAsync(60_000));

  await recoverConnection();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(listUploads()).toContainEqual(['Rutina de pecho']);
  expect(serverRoutines[0]).toMatchObject({ name: 'Rutina de pierna' });
  await returnToApp();

  expect(screen.getByText('Rutina de pierna')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina de pecho')).not.toBeOnTheScreen();
});

it('keeps an offline edit made with the clock ahead when it is the newest', async () => {
  await openAppWithRoutine();
  movePhoneClockAhead(3_600_000);
  const recoverConnection = await goOffline();
  Object.assign(serverRoutines[0], { name: 'Rutina de pierna', updated_at: readServerDate() });
  await act(async () => jest.advanceTimersByTimeAsync(60_000));
  await renameRoutine('Rutina A', 'Rutina de pecho');
  await screen.findByText('Rutina de pecho');
  await act(async () => jest.advanceTimersByTimeAsync(60_000));

  await recoverConnection();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(serverRoutines[0]).toMatchObject({ name: 'Rutina de pecho' });
  await returnToApp();

  expect(screen.getByText('Rutina de pecho')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina de pierna')).not.toBeOnTheScreen();
});

it.each([
  { download: 'a later download', startDownload: returnToApp },
  { download: 'the first download', startDownload: signInAgain },
])(
  'downloads again the rows that had pending changes, also in the first download ($download)',
  async ({ startDownload }) => {
    await openAppWithEditReplacedElsewhere();
    const changedRoutine = {
      ...noChanges,
      routines: [expect.objectContaining({ id: '1', name: 'Rutina de pierna' })],
    };

    await startDownload();
    expect(lastDownload()).toEqual(changedRoutine);
    await returnToApp();
    expect(lastDownload()).toEqual(changedRoutine);

    expect(screen.getByText('Rutina de pierna')).toBeOnTheScreen();
    await returnToApp();
    expect(lastDownload()).toEqual(noChanges);
  },
);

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

it('updates an open exercise without unsaved changes', async () => {
  backUpExercise();
  const secondSet = { ...serverPlannedSets[0], id: '5', position: 2, reps: 10 };
  serverPlannedSets.push(secondSet);
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '10', '20', 'kg'],
  ]);

  Object.assign(serverPlannedSets[0], {
    reps: 8,
    weight: 45,
    weight_unit: 'lb',
    updated_at: laterDate,
  });
  Object.assign(secondSet, { updated_at: laterDate, deleted_at: laterDate });
  serverPlannedSets.push({ ...serverPlannedSets[0], id: '6', position: 3, reps: 6 });
  await returnToApp();

  expect(savedSets()).toEqual([
    ['1', '8', '45', 'lb'],
    ['2', '6', '45', 'lb'],
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Igualar todas' }));
  await saveSets();
  await waitFor(() => expect(serverPlannedSets[2]).toMatchObject({ reps: 8, weight: 45 }));
  expect(serverPlannedSets[0]).toMatchObject({ reps: 8, updated_at: laterDate });
});

it('saves the weight with the unit that was on screen', async () => {
  backUpExercise();
  const [firstSet] = serverPlannedSets;
  const secondSet = { ...firstSet, id: '5', position: 2, reps: 10, weight: 25 };
  const thirdSet = { ...firstSet, id: '6', position: 3 };
  serverPlannedSets.push(secondSet, thirdSet);
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '22,5');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 3' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));

  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '0');
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await screen.findByText('Escribe repeticiones entre 1 y 999.');

  // With the same unit, the screen shows what changed elsewhere next to what was written.
  Object.assign(secondSet, { reps: 5, weight: 30, updated_at: laterDate });
  await returnToApp();
  expect(screen.getByText('Escribe repeticiones entre 1 y 999.')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '12');
  await waitFor(() =>
    expect(screen.queryByText('Escribe repeticiones entre 1 y 999.')).not.toBeOnTheScreen(),
  );
  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'kg'],
    ['2', '5', '30', 'kg'],
    ['3', '10', '25', 'kg'],
  ]);

  const newestDate = '2026-01-03T00:00:00.000Z';
  Object.assign(firstSet, { weight_unit: 'lb', updated_at: newestDate });
  Object.assign(secondSet, { reps: 6, weight: 65, weight_unit: 'lb', updated_at: newestDate });
  await returnToApp();
  const setsOnScreen = [
    ['1', '12', '22,5', 'kg'],
    ['2', '6', '65', 'lb'],
    ['3', '10', '25', 'kg'],
  ];
  expect(savedSets()).toEqual(setsOnScreen);
  await saveSets();

  await openExercise('Press de banca');
  expect(savedSets()).toEqual(setsOnScreen);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(4));
  expect(serverPlannedSets).toEqual([
    expect.objectContaining({ reps: 12, weight: 22.5, weight_unit: 'kg', deleted_at: null }),
    expect.objectContaining({ reps: 6, weight: 65, weight_unit: 'lb', deleted_at: null }),
    expect.objectContaining({ id: '6', deleted_at: expect.any(String) }),
    expect.objectContaining({ reps: 10, weight: 25, weight_unit: 'kg', deleted_at: null }),
  ]);
});

it('shows that the open routine was deleted elsewhere', async () => {
  backUpExercise();
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');

  Object.assign(serverRoutines[0], { updated_at: laterDate, deleted_at: laterDate });
  await returnToApp();

  // The exercise cannot be saved in a routine that no longer exists.
  expect(screen.getByText(DELETED_ROUTINE)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Listo' })).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  expect(screen.getByText(DELETED_ROUTINE)).toBeOnTheScreen();
  expect(screen.queryByLabelText('Nombre')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Guardar rutina' })).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(await screen.findByText('Aún no tienes rutinas.')).toBeOnTheScreen();
});

it('shows that the open exercise was removed elsewhere', async () => {
  backUpExercise();
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '8');

  Object.assign(serverRoutineExercises[0], { updated_at: laterDate, deleted_at: laterDate });
  await returnToApp();

  expect(screen.getByText('Este ejercicio se quitó en otro dispositivo.')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Repeticiones, serie 1')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Listo' })).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Quitar ejercicio' })).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(await screen.findByDisplayValue('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByText('Press de banca')).not.toBeOnTheScreen();
});

it.each(['name', 'sets'])(
  'shows that the routine was deleted elsewhere while adding an exercise (%s)',
  async (openScreen) => {
    await openAppWithRoutine();
    await openEditor('Rutina A');
    await fireEvent.press(screen.getByRole('button', { name: 'Agregar ejercicio' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Crear ejercicio nuevo' }));
    await screen.findByRole('header', { name: 'Nuevo ejercicio' });
    await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Press de banca');
    if (openScreen === 'sets') {
      await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
      await screen.findByRole('header', { name: 'Press de banca' });
    }

    Object.assign(serverRoutines[0], { updated_at: laterDate, deleted_at: laterDate });
    await returnToApp();

    expect(screen.getByText(DELETED_ROUTINE)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Continuar' })).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Listo' })).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(await screen.findByRole('header', { name: 'Editar rutina' })).toBeOnTheScreen();
    expect(screen.getByText(DELETED_ROUTINE)).toBeOnTheScreen();
  },
);

it('lists exercises with the same position in the same order on every device', async () => {
  backUpExercise();
  const [exercise] = serverExercises;
  const [routineExercise] = serverRoutineExercises;
  // Added on two devices without connection. Each one saves its own first.
  serverExercises.push({ ...exercise, id: '9', name: 'Aperturas' });
  await openAppWithRoutine();
  serverRoutineExercises.push({ ...routineExercise, id: '1', exercise_id: '9' });
  await returnToApp();
  await openEditor('Rutina A');
  await screen.findByText('Press de banca');
  const namesOnThisDevice = exerciseNames();

  await screen.unmount();
  startWithEmptyDatabase();
  serverRoutineExercises.reverse();
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor('Rutina A');
  await screen.findByText('Press de banca');

  expect(exerciseNames()).toEqual(['Aperturas', 'Press de banca']);
  expect(namesOnThisDevice).toEqual(['Aperturas', 'Press de banca']);
});

it('does not join a recovery started with the rejected session', async () => {
  serverRoutines.push({ ...backedUpRoutine });
  startWithRejectedSession();
  const refusedDownload = holdNextDownload();
  await renderRouter('./app', { initialUrl: '/' });

  await signIn();

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  await act(async () => refusedDownload.answer());
  await act(async () => jest.advanceTimersByTimeAsync(20_000));
  expect(screen.getByText('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();
});

it('keeps the weight on screen when only its unit was changed', async () => {
  backUpExercise();
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));

  Object.assign(serverPlannedSets[0], { reps: 8, weight: 30, updated_at: laterDate });
  await returnToApp();

  expect(savedSets()).toEqual([['1', '8', '20', 'lb']]);
  await saveSets();
  await waitFor(() => expect(serverPlannedSets[0]).toMatchObject({ weight_unit: 'lb' }));
  expect(serverPlannedSets[0]).toMatchObject({ reps: 8, weight: 20 });
});

it('keeps only the written weight when a second download has another unit', async () => {
  backUpExercise();
  const secondSet = { ...serverPlannedSets[0], id: '5', position: 2 };
  serverPlannedSets.push(secondSet);
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '22,5');
  Object.assign(serverPlannedSets[0], { weight_unit: 'lb', updated_at: laterDate });
  Object.assign(secondSet, { weight_unit: 'lb', updated_at: laterDate });
  await returnToApp();

  Object.assign(secondSet, { weight: 45, updated_at: '2026-01-03T00:00:00.000Z' });
  await returnToApp();

  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'kg'],
    ['2', '12', '45', 'lb'],
  ]);
  await saveSets();
  await waitFor(() =>
    expect(serverPlannedSets[0]).toMatchObject({ weight: 22.5, weight_unit: 'kg' }),
  );
  expect(secondSet).toMatchObject({ weight: 45, weight_unit: 'lb' });
});

it.each([
  {
    change: 'deletes the set',
    changeElsewhere: () => Object.assign(serverPlannedSets[1], { deleted_at: laterDate }),
  },
  {
    change: 'changes the unit',
    changeElsewhere: () => Object.assign(serverPlannedSets[0], { weight_unit: 'lb' }),
  },
])('closes the undo of a removed set when a download $change', async ({ changeElsewhere }) => {
  backUpExercise();
  serverPlannedSets.push({ ...serverPlannedSets[0], id: '5', position: 2 });
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));

  // A download that does not change the exercise keeps the undo.
  serverRoutines.push({ ...backedUpRoutine, id: '2', name: 'Rutina B' });
  await returnToApp();
  expect(screen.getByRole('button', { name: 'Deshacer' })).toBeOnTheScreen();

  changeElsewhere();
  await returnToApp();

  expect(screen.queryByText('Serie 2 quitada')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeOnTheScreen();
  expect(savedSets()).toHaveLength(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  expect(screen.getByRole('button', { name: 'Deshacer' })).toBeOnTheScreen();
});

it('lists sets with the same position in the same order on every device', async () => {
  backUpExercise();
  const [firstSet] = serverPlannedSets;
  // Added on two devices without connection. This one has its own first.
  Object.assign(firstSet, { id: '9', reps: 9 });
  await openAppWithRoutine();
  serverPlannedSets.push({ ...firstSet, id: '1', reps: 1 });
  await returnToApp();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  const setsOnThisDevice = savedSets();

  await screen.unmount();
  startWithEmptyDatabase();
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor('Rutina A');
  await openExercise('Press de banca');

  const sameOrder = [
    ['1', '1', '20', 'kg'],
    ['2', '9', '20', 'kg'],
  ];
  expect(savedSets()).toEqual(sameOrder);
  expect(setsOnThisDevice).toEqual(sameOrder);
});

it('shows the unit of each set when they differ', async () => {
  await openExerciseWithMixedUnits();

  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '12', '45', 'lb'],
  ]);
  expect(shownUnits()).toEqual(['kg', 'lb']);
  expect(screen.getByRole('radio', { name: 'kg' })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: 'lb' })).not.toBeChecked();

  // With a single unit, only the selector shows it.
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  expect(shownUnits()).toEqual([]);
  expect(screen.getByRole('radio', { name: 'kg' })).toBeChecked();
});

it('applies the chosen unit to every set without converting', async () => {
  await openExerciseWithMixedUnits();
  await fireEvent.press(screen.getByRole('radio', { name: 'kg' }));
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '12', '45', 'kg'],
  ]);

  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));

  const setsInPounds = [
    ['1', '12', '20', 'lb'],
    ['2', '12', '45', 'lb'],
  ];
  expect(savedSets()).toEqual(setsInPounds);
  expect(shownUnits()).toEqual([]);
  expect(screen.getByRole('radio', { name: 'lb' })).toBeChecked();
  await saveSets();
  await waitFor(() =>
    expect(serverPlannedSets).toEqual([
      expect.objectContaining({ weight: 20, weight_unit: 'lb' }),
      expect.objectContaining({ weight: 45, weight_unit: 'lb' }),
    ]),
  );
  await openExercise('Press de banca');
  expect(savedSets()).toEqual(setsInPounds);
});

it('copies the unit when adding, equalizing and restoring sets', async () => {
  await openExerciseWithMixedUnits();

  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));
  const mixedSets = [
    ['1', '12', '20', 'kg'],
    ['2', '12', '45', 'lb'],
    ['3', '12', '45', 'lb'],
  ];
  expect(savedSets()).toEqual(mixedSets);
  await saveSets();
  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar ejercicio' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Deshacer' }));
  await openExercise('Press de banca');
  expect(savedSets()).toEqual(mixedSets);

  await fireEvent.press(screen.getByRole('button', { name: 'Igualar todas' }));
  await saveSets();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '12', '20', 'kg'],
    ['3', '12', '20', 'kg'],
  ]);
});

it('shows a set from another device with its own unit while writing', async () => {
  await openExerciseWithOneSet();
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '22,5');

  serverPlannedSets.push({
    ...serverPlannedSets[0],
    id: '5',
    position: 2,
    weight: 100,
    weight_unit: 'lb',
  });
  await returnToApp();

  const setsOnScreen = [
    ['1', '12', '22,5', 'kg'],
    ['2', '12', '100', 'lb'],
  ];
  expect(savedSets()).toEqual(setsOnScreen);
  expect(shownUnits()).toEqual(['kg', 'lb']);
  await saveSets();
  await waitFor(() => expect(serverPlannedSets[0]).toMatchObject({ weight: 22.5 }));
  expect(serverPlannedSets[1]).toMatchObject({ weight: 100, weight_unit: 'lb' });
  await openExercise('Press de banca');
  expect(savedSets()).toEqual(setsOnScreen);
});

it('restores sets with the same position in the order they were shown', async () => {
  backUpExercise();
  const [firstSet] = serverPlannedSets;
  Object.assign(firstSet, { id: '9', reps: 9 });
  // Several, because the copies get random ids that could be in order by chance.
  for (let id = 8; id >= 1; id--) serverPlannedSets.push({ ...firstSet, id: `${id}`, reps: id });
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  const shownReps = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  expect(savedSets().map(([, reps]) => reps)).toEqual(shownReps);

  await fireEvent.press(screen.getByRole('button', { name: 'Quitar ejercicio' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Deshacer' }));
  await waitFor(() => expect(serverPlannedSets).toHaveLength(18));
  await openExercise('Press de banca');

  expect(savedSets().map(([, reps]) => reps)).toEqual(shownReps);
});

it('downloads again when the connection returns while a download is failing', async () => {
  await openAppWithTwoRoutines();
  changeRoutinesElsewhere();
  const lostDownload = holdNextDownload();
  await returnToApp();
  const recoverConnection = await goOffline();

  await recoverConnection();
  await act(async () => lostDownload.fail());

  await expectRoutinesChangedElsewhere();
});

it('does not upload when the session was rejected', async () => {
  await openAppWithRoutine();
  await goOffline();
  await renameRoutine('Rutina A', 'Rutina de pierna');
  await screen.findByText('Rutina de pierna');
  await screen.unmount();
  startSupabaseServer();
  startWithNetwork();
  startWithRejectedSession();
  const downloads = countDownloads();

  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByRole('button', { name: 'Entrar' });
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(countDownloads()).toBe(downloads + 1);
  expect(listUploads()).toEqual([]);
});

it.each([
  {
    edit: 'a weight',
    change: () => fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '22,5'),
    setsOnScreen: [
      ['1', '12', '22,5', 'kg'],
      ['2', '12', '45', 'lb'],
    ],
  },
  {
    edit: 'a new set',
    change: () => fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' })),
    setsOnScreen: [
      ['1', '12', '20', 'kg'],
      ['2', '12', '45', 'lb'],
      ['3', '12', '20', 'kg'],
    ],
  },
])(
  'shows the version of the other device in the sets that were not changed ($edit)',
  async ({ change, setsOnScreen }) => {
    backUpExercise();
    const [firstSet] = serverPlannedSets;
    const secondSet = { ...firstSet, id: '5', position: 2 };
    serverPlannedSets.push(secondSet);
    await openAppWithRoutine();
    await openEditor('Rutina A');
    await openExercise('Press de banca');
    await change();

    Object.assign(secondSet, { weight: 45, weight_unit: 'lb', updated_at: laterDate });
    await returnToApp();

    expect(savedSets()).toEqual(setsOnScreen);
    await saveSets();
    await waitFor(() => expect(listUploads()).toHaveLength(1));
    await openExercise('Press de banca');
    expect(savedSets()).toEqual(setsOnScreen);
    const [[, , firstWeight]] = setsOnScreen;
    expect(firstSet).toMatchObject({
      weight: Number(firstWeight.replace(',', '.')),
      weight_unit: 'kg',
    });
    expect(secondSet).toMatchObject({ weight: 45, weight_unit: 'lb', updated_at: laterDate });
  },
);

it('shows a new set with its weight when it arrives with another unit', async () => {
  backUpExercise();
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '22,5');

  Object.assign(serverPlannedSets[0], { weight_unit: 'lb', updated_at: laterDate });
  const newSet = { ...serverPlannedSets[0], id: '5', position: 2, reps: 6, weight: 100 };
  serverPlannedSets.push(newSet);
  await returnToApp();

  const setsOnScreen = [
    ['1', '12', '22,5', 'kg'],
    ['2', '6', '100', 'lb'],
  ];
  expect(savedSets()).toEqual(setsOnScreen);
  // Leaving without saving changes nothing.
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'lb'],
    ['2', '6', '100', 'lb'],
  ]);
});

it('does not change a new set that arrived with another unit when saving', async () => {
  backUpExercise();
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '22,5');
  Object.assign(serverPlannedSets[0], { weight_unit: 'lb', updated_at: laterDate });
  const newSet = { ...serverPlannedSets[0], id: '5', position: 2, reps: 6, weight: 100 };
  serverPlannedSets.push(newSet);
  await returnToApp();

  await saveSets();

  await waitFor(() =>
    expect(serverPlannedSets[0]).toMatchObject({ weight: 22.5, weight_unit: 'kg' }),
  );
  expect(newSet).toMatchObject({
    reps: 6,
    weight: 100,
    weight_unit: 'lb',
    updated_at: laterDate,
  });
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'kg'],
    ['2', '6', '100', 'lb'],
  ]);
});

it('saves the unit with a weight changed offline', async () => {
  backUpExercise();
  await openAppWithRoutine();
  await openEditor('Rutina A');
  const recoverConnection = await goOffline();
  await openExercise('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '25');
  await saveSets();
  changeUnitElsewhere();

  await recoverConnection();

  await waitFor(() => expect(serverPlannedSets[0]).toMatchObject({ weight_unit: 'kg' }));
  expect(serverPlannedSets[0]).toMatchObject({ weight: 25 });
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['1', '12', '25', 'kg']]);
});

it('keeps the newest weight with its unit when another device changes only the unit', async () => {
  await openExerciseWithOneSet();
  const recoverConnection = await goOffline();
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '25');
  await saveSets();
  const newestDate = new Date(Date.now() + 60_000).toISOString();
  Object.assign(serverPlannedSets[0], { weight_unit: 'lb', updated_at: newestDate });

  await recoverConnection();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  // The whole set wins, so the 25 kg are lost.
  expect(serverPlannedSets[0]).toMatchObject({ weight: 20, weight_unit: 'lb' });
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['1', '12', '20', 'lb']]);
});

it('keeps the unit of the other sets when one weight changes offline', async () => {
  backUpExercise();
  const secondSet = { ...serverPlannedSets[0], id: '5', position: 2 };
  serverPlannedSets.push(secondSet);
  await openAppWithRoutine();
  await openEditor('Rutina A');
  const recoverConnection = await goOffline();
  await openExercise('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '25');
  await saveSets();
  Object.assign(secondSet, { weight: 45, weight_unit: 'lb', updated_at: laterDate });

  await recoverConnection();

  await waitFor(() =>
    expect(serverPlannedSets[0]).toMatchObject({ weight: 25, weight_unit: 'kg' }),
  );
  expect(secondSet).toMatchObject({ weight: 45, weight_unit: 'lb', updated_at: laterDate });
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '25', 'kg'],
    ['2', '12', '45', 'lb'],
  ]);
});

it('saves the unit with a set added offline with weight', async () => {
  backUpExercise();
  await openAppWithRoutine();
  await openEditor('Rutina A');
  const recoverConnection = await goOffline();
  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 2'), '25');
  await saveSets();
  changeUnitElsewhere();

  await recoverConnection();

  await waitFor(() => expect(serverPlannedSets).toHaveLength(2));
  expect(serverPlannedSets[1]).toMatchObject({ weight: 25, weight_unit: 'kg' });
});

it('keeps the unit of a set when only its reps change offline', async () => {
  backUpExercise();
  serverPlannedSets.push({ ...serverPlannedSets[0], id: '5', position: 2 });
  await openAppWithRoutine();
  await openEditor('Rutina A');
  const recoverConnection = await goOffline();
  await openExercise('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '8');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  await saveSets();
  changeUnitElsewhere();

  await recoverConnection();

  // The whole set wins, so the 45 lb of the other device are lost.
  await waitFor(() =>
    expect(serverPlannedSets[0]).toMatchObject({ reps: 8, weight: 20, weight_unit: 'kg' }),
  );
  expect(serverPlannedSets[1]).toMatchObject({ deleted_at: expect.any(String) });
  expect(lastUpload().routine_exercises).toEqual([]);
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['1', '8', '20', 'kg']]);
});

it('shows the weights of the other device when the unit is again the saved one', async () => {
  await openExerciseWithOneSet();
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  changeWeightsElsewhere();
  await returnToApp();
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'lb'],
    ['2', '12', '50', 'kg'],
  ]);

  await fireEvent.press(screen.getByRole('radio', { name: 'kg' }));

  expect(savedSets()).toEqual([
    ['1', '12', '30', 'kg'],
    ['2', '12', '50', 'kg'],
  ]);
  await saveSets();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(listUploads()).toEqual([]);
  expect(serverPlannedSets.map(({ weight }) => weight)).toEqual([30, 50]);
});

it('shows the new weight and unit of a set that arrived with another unit', async () => {
  await openExerciseWithOneSet();
  const newSet = await receiveSetInPoundsWhileWriting();

  const newestDate = '2026-01-03T00:00:00.000Z';
  Object.assign(newSet, { weight: 45, weight_unit: 'kg', updated_at: newestDate });
  await returnToApp();

  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'kg'],
    ['2', '12', '45', 'kg'],
  ]);
  await saveSets();
  await waitFor(() => expect(serverPlannedSets[0]).toMatchObject({ weight: 22.5 }));
  expect(newSet).toMatchObject({ weight: 45, updated_at: newestDate });
});

it('keeps the weight of a new set and the written one when a unit is chosen', async () => {
  await openExerciseWithOneSet();
  const newSet = await receiveSetInPoundsWhileWriting();

  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));

  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'lb'],
    ['2', '12', '100', 'lb'],
  ]);
  await saveSets();
  await waitFor(() => expect(serverPlannedSets[0]).toMatchObject({ weight: 22.5 }));
  expect(newSet).toMatchObject({ weight: 100, updated_at: firstDate });
});

it('keeps the weights written after a download when the unit changes', async () => {
  await openExerciseWithOneSet();
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  changeWeightsElsewhere();
  await returnToApp();
  await fireEvent.changeText(screen.getByLabelText('Peso en lb, serie 1'), '25');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 2'), '60');
  const writtenSets = [
    ['1', '12', '25', 'kg'],
    ['2', '12', '60', 'kg'],
  ];

  await fireEvent.press(screen.getByRole('radio', { name: 'kg' }));
  expect(savedSets()).toEqual(writtenSets);

  Object.assign(serverPlannedSets[0], { weight: 35, updated_at: '2026-01-03T00:00:00.000Z' });
  await returnToApp();
  expect(savedSets()).toEqual(writtenSets);
  await saveSets();
  await waitFor(() => expect(serverPlannedSets.map(({ weight }) => weight)).toEqual([25, 60]));
});

it('restores a set that arrived with another unit after its unit is chosen', async () => {
  await openExerciseWithOneSet();
  await receiveSetInPoundsWhileWriting();
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  expect(screen.getByRole('button', { name: 'Deshacer' })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));

  expect(savedSets()).toEqual([['1', '12', '22,5', 'lb']]);
  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));
  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'lb'],
    ['2', '12', '100', 'lb'],
  ]);
});

it('keeps the unit of a set when its weight is cleared offline', async () => {
  await openExerciseWithOneSet();
  const recoverConnection = await goOffline();
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '');
  await saveSets();
  changeUnitElsewhere();

  await recoverConnection();

  await waitFor(() => expect(serverPlannedSets[0]).toMatchObject({ weight: null }));
  expect(lastUpload().routine_exercises).toEqual([]);
  expect(serverPlannedSets[0]).toMatchObject({ weight_unit: 'kg' });
});

it('shows a weight from another device after the written one was undone', async () => {
  await openExerciseWithOneSet();
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '25');
  Object.assign(serverPlannedSets[0], { reps: 8, updated_at: laterDate });
  await returnToApp();
  expect(savedSets()).toEqual([['1', '8', '25', 'kg']]);

  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '20');
  const newestDate = '2026-01-03T00:00:00.000Z';
  Object.assign(serverPlannedSets[0], { weight: 30, updated_at: newestDate });
  await returnToApp();

  expect(savedSets()).toEqual([['1', '8', '30', 'kg']]);
  await saveSets();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(serverPlannedSets[0]).toMatchObject({ weight: 30, updated_at: newestDate });
});

it('keeps the unit of the weight written in a new set', async () => {
  await openExerciseWithOneSet();
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 2'), '25');

  Object.assign(serverPlannedSets[0], { weight_unit: 'lb', updated_at: laterDate });
  await returnToApp();

  expect(savedSets()).toEqual([
    ['1', '12', '20', 'lb'],
    ['2', '12', '25', 'kg'],
  ]);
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

/**
 * The phone, with its clock ahead, did not receive the reply to its edit, so it is still pending.
 * Another device edited the same routine later.
 */
async function openAppWithEditReplacedElsewhere() {
  await openAppWithRoutine();
  movePhoneClockAhead(24 * 3_600_000);
  const recoverReplies = loseReplies();
  await renameRoutine('Rutina A', 'Rutina de pecho');
  await screen.findByText('Rutina de pecho');
  await waitFor(() => expect(serverRoutines[0]).toMatchObject({ name: 'Rutina de pecho' }));

  await act(async () => jest.advanceTimersByTimeAsync(60_000));
  Object.assign(serverRoutines[0], { name: 'Rutina de pierna', updated_at: readServerDate() });
  recoverReplies();
}

/** Edits one routine, deletes the other and creates a third one. */
function changeRoutinesElsewhere() {
  const [routineB, routineA] = serverRoutines;
  Object.assign(routineA, { name: 'Rutina de pierna', updated_at: laterDate });
  Object.assign(routineB, { updated_at: laterDate, deleted_at: laterDate });
  serverRoutines.push({ ...backedUpRoutine, id: '3', name: 'Rutina C', created_at: laterDate });
}

function changeUnitElsewhere() {
  Object.assign(serverPlannedSets[0], { weight: 45, weight_unit: 'lb', updated_at: laterDate });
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
    type: 'reps',
    created_at: firstDate,
    updated_at: firstDate,
  });
  serverRoutineExercises.push({
    id: '3',
    routine_id: '1',
    exercise_id: '2',
    position: 1,
    rest_seconds: null,
    ...dates,
  });
  serverPlannedSets.push({
    id: '4',
    routine_exercise_id: '3',
    position: 1,
    reps: 12,
    duration_seconds: null,
    is_to_failure: false,
    weight: 20,
    weight_unit: 'kg',
    ...dates,
  });
}

/** Also waits until the download ends. */
async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

/** The app forgets what it downloaded, but keeps its data and its pending changes. */
async function signInAgain() {
  await screen.unmount();
  startWithRejectedSession();
  await renderRouter('./app', { initialUrl: '/' });
  await signIn();
  await screen.findByRole('header', { name: 'Tus rutinas' });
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

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

async function saveSets() {
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
}

/** The position, reps, weight and unit in the fields of each set. */
function savedSets() {
  const weights = screen.getAllByLabelText(/^Peso en (kg|lb), serie \d+$/);
  return screen.getAllByLabelText(/^Repeticiones, serie \d+$/).map((reps, index) => {
    const weight = weights[index];
    const [, unit, position] = /^Peso en (kg|lb), serie (\d+)$/.exec(
      weight.props.accessibilityLabel,
    )!;
    return [position, reps.props.value, weight.props.value, unit];
  });
}

/** The unit inside each weight field. The screen reader finds it in the label of the field. */
function shownUnits() {
  return screen
    .getAllByText(/^(kg|lb)$/, { includeHiddenElements: true })
    .filter((unit) => unit.props['aria-hidden'])
    .map((unit) => unit.props.children);
}

function exerciseNames() {
  return screen.getAllByText(/^(Aperturas|Press de banca)$/).map((name) => name.props.children);
}

async function signIn() {
  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
}

/** One set of 20 kg. */
async function openExerciseWithOneSet() {
  backUpExercise();
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
}

/** One set of 20 kg and another of 45 lb. */
async function openExerciseWithMixedUnits() {
  backUpExercise();
  serverPlannedSets.push({
    ...serverPlannedSets[0],
    id: '5',
    position: 2,
    weight: 45,
    weight_unit: 'lb',
  });
  await openAppWithRoutine();
  await openEditor('Rutina A');
  await openExercise('Press de banca');
}

/** Still in kg, changes the set to 30 and adds another of 50. */
function changeWeightsElsewhere() {
  Object.assign(serverPlannedSets[0], { weight: 30, updated_at: laterDate });
  serverPlannedSets.push({ ...serverPlannedSets[0], id: '5', position: 2, weight: 50 });
}

/** The first set has 22,5 kg written when the other device changes to lb and adds one of 100 lb. */
async function receiveSetInPoundsWhileWriting() {
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '22,5');
  const newSet = {
    ...serverPlannedSets[0],
    id: '5',
    position: 2,
    weight: 100,
    weight_unit: 'lb',
  };
  Object.assign(serverPlannedSets[0], { weight_unit: 'lb', updated_at: laterDate });
  serverPlannedSets.push(newSet);
  await returnToApp();
  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'kg'],
    ['2', '12', '100', 'lb'],
  ]);
  return newSet;
}
