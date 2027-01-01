import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { colors } from '@/shared/ui';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import { pauseQueries, runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import {
  startSignedIn,
  startSignedOut,
  startWithRejectedSession,
} from '../test-support/secure-store';
import {
  account,
  countDownloads,
  lastUpload,
  listUploads,
  loseConnection,
  loseReplies,
  pauseServer,
  pauseUploads,
  serverExercises,
  serverPlannedSets,
  serverRoutineExercises,
  serverRoutines,
  startSupabaseServer,
} from '../test-support/supabase-server';

const firstDate = '2026-01-01T00:00:00.000Z';

const backedUpRoutine = {
  id: '1',
  name: 'Rutina A',
  is_available: true,
  created_at: firstDate,
  updated_at: firstDate,
  deleted_at: null,
};

type SetValues = { reps: string; weight?: string };

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('shows a new exercise with its number of sets, also after reopening the app', async () => {
  await openNewRoutine('Rutina A');

  await addExercise('Press de banca', [{ reps: '12' }, { reps: '10' }, { reps: '8' }]);
  await addExercise('Aperturas', [{ reps: '15' }]);

  expect(await screen.findByText('Aperturas')).toBeOnTheScreen();
  expect(screen.getByText('1 serie')).toBeOnTheScreen();
  expect(screen.getByText('Press de banca')).toBeOnTheScreen();
  expect(screen.getByText('3 series')).toBeOnTheScreen();

  await reopenRoutine('Rutina A');
  expect(await screen.findByText('Press de banca')).toBeOnTheScreen();
  expect(screen.getByText('3 series')).toBeOnTheScreen();
  expect(screen.getByText('1 serie')).toBeOnTheScreen();
});

it('adds an exercise offline', async () => {
  await openNewRoutine('Rutina A');
  await goOffline();

  await addExercise('Press de banca', [{ reps: '12' }]);

  expect(await screen.findByText('Press de banca')).toBeOnTheScreen();
  await reopenRoutine('Rutina A');
  expect(await screen.findByText('Press de banca')).toBeOnTheScreen();
});

it('lists exercises in the order they were added', async () => {
  await openNewRoutine('Rutina A');

  await addExercise('Press de banca', [{ reps: '12' }]);
  await addExercise('Aperturas', [{ reps: '12' }]);
  await addExercise('Fondos', [{ reps: '12' }]);
  await reopenRoutine('Rutina A');

  await screen.findByText('Press de banca');
  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos']);
});

it('keeps unsaved routine changes when adding an exercise', async () => {
  await openNewRoutine('Rutina A');
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Rutina de pecho');
  await fireEvent(
    screen.getByRole('switch', { name: 'Disponible para entrenar' }),
    'valueChange',
    false,
  );

  await addExercise('Press de banca', [{ reps: '12' }]);

  expect(await screen.findByText('Press de banca')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('Rutina de pecho')).toBeOnTheScreen();
  expect(screen.getByRole('switch', { name: 'Disponible para entrenar' })).toHaveProp(
    'value',
    false,
  );
});

it('saves the exercise only once when the button is pressed twice', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([{ reps: '12' }]);

  const saveButton = screen.getByRole('button', { name: 'Listo' });
  const resumeQueries = pauseQueries();
  await fireEvent.press(saveButton);
  await fireEvent.press(saveButton);
  await act(async () => resumeQueries());

  await screen.findByRole('header', { name: 'Editar rutina' });
  expect(await screen.findAllByText('Press de banca')).toHaveLength(1);
});

it('keeps the routines when updating from the previous version', async () => {
  startWithPreviousVersion();

  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'No disponibles (1)' })).toBeOnTheScreen();
  await openEditor('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }]);
  expect(await screen.findByText('Press de banca')).toBeOnTheScreen();
});

it('keeps the reps and weight of each set when opening the exercise again', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
    { reps: '8' },
  ]);

  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '10', '25', 'kg'],
    ['3', '8', '', 'kg'],
  ]);

  await reopenRoutine('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '10', '25', 'kg'],
    ['3', '8', '', 'kg'],
  ]);
});

it('keeps the weight unit in pounds', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([{ reps: '12', weight: '45' }]);
  expect(screen.getByRole('radio', { name: 'kg' })).toBeChecked();

  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));

  expect(screen.getByRole('radio', { name: 'lb' })).toBeChecked();
  expect(screen.getByLabelText('Peso en lb, serie 1')).toHaveDisplayValue('45');
  await saveSets();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['1', '12', '45', 'lb']]);
});

it('starts a new set with the values of the previous one', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  expect(repsInput(1)).toHaveDisplayValue('');
  expect(weightInput(1)).toHaveDisplayValue('');

  await fillSets([{ reps: '12', weight: '20' }]);
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));

  expect(repsInput(2)).toHaveDisplayValue('12');
  expect(weightInput(2)).toHaveDisplayValue('20');
});

it('removes only the chosen set', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
    { reps: '8', weight: '30' },
  ]);

  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));

  expect(repsInput(1)).toHaveDisplayValue('12');
  expect(weightInput(1)).toHaveDisplayValue('20');
  expect(repsInput(2)).toHaveDisplayValue('8');
  expect(weightInput(2)).toHaveDisplayValue('30');
  await saveSets();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '8', '30', 'kg'],
  ]);
});

it('accepts a decimal weight with a comma', async () => {
  await openNewRoutine('Rutina A');

  await addExercise('Press de banca', [
    { reps: '12', weight: '22,5' },
    { reps: '10', weight: '27.25' },
  ]);

  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'kg'],
    ['2', '10', '27,25', 'kg'],
  ]);
});

it('does not continue with a blank name', async () => {
  await openNewRoutine('Rutina A');
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar ejercicio' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear ejercicio nuevo' }));
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });

  await fireEvent.changeText(screen.getByLabelText('Nombre'), '   ');
  await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

  expect(await screen.findByText('Escribe un nombre para el ejercicio.')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Nuevo ejercicio' })).toBeOnTheScreen();
  await expectNoExercises('Rutina A');
});

it('does not save an exercise without sets', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));

  expect(await screen.findByText('Agrega al menos una serie.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await waitFor(() =>
    expect(screen.queryByText('Agrega al menos una serie.')).not.toBeOnTheScreen(),
  );
  expect(repsInput(1)).toHaveDisplayValue('');
  await expectNoExercises('Rutina A');
});

it('does not save a set without valid reps', async () => {
  const message = 'Escribe repeticiones entre 1 y 999.';
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([{ reps: '12' }, { reps: '' }]);
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));

  expect(await screen.findAllByText(message)).toHaveLength(1);
  expect(repsInput(2)).toHaveStyle({ borderColor: colors.error });
  for (const invalidReps of ['0', '1000', '2,5', '-3', 'diez']) {
    await fireEvent.changeText(repsInput(2), '1');
    await waitFor(() => expect(screen.queryByText(message)).not.toBeOnTheScreen());
    await fireEvent.changeText(repsInput(2), invalidReps);
    expect(await screen.findByText(message)).toBeOnTheScreen();
  }
  await fireEvent.changeText(repsInput(2), '999');
  await waitFor(() => expect(screen.queryByText(message)).not.toBeOnTheScreen());
  await expectNoExercises('Rutina A');
});

it('does not save a set with an invalid weight', async () => {
  const message = 'Escribe un peso entre 0,01 y 999,99, o déjalo vacío.';
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([
    { reps: '12', weight: '20' },
    { reps: '10', weight: '0' },
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));

  expect(await screen.findAllByText(message)).toHaveLength(1);
  expect(weightInput(2)).toHaveStyle({ borderColor: colors.error });
  for (const invalidWeight of ['1000', '-5', '1,2,3', ',', '.', '1,125', ',125', 'veinte']) {
    await fireEvent.changeText(weightInput(2), '');
    await waitFor(() => expect(screen.queryByText(message)).not.toBeOnTheScreen());
    await fireEvent.changeText(weightInput(2), invalidWeight);
    expect(await screen.findByText(message)).toBeOnTheScreen();
  }
  for (const validWeight of ['0,01', '999,99']) {
    await fireEvent.changeText(weightInput(2), validWeight);
    await waitFor(() => expect(screen.queryByText(message)).not.toBeOnTheScreen());
    await fireEvent.changeText(weightInput(2), '0');
    await screen.findByText(message);
  }
  await expectNoExercises('Rutina A');
});

it('keeps the values and saves nothing when saving fails halfway', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
  ]);
  runOnDatabase(`
    CREATE TRIGGER reject_second_set BEFORE INSERT ON planned_sets WHEN NEW.position = 2
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));

  expect(
    await screen.findByText('No se pudo guardar el ejercicio. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
  expect(repsInput(1)).toHaveDisplayValue('12');
  expect(weightInput(1)).toHaveDisplayValue('20');
  expect(repsInput(2)).toHaveDisplayValue('10');
  expect(weightInput(2)).toHaveDisplayValue('25');
  expect(screen.getByRole('button', { name: 'Listo' })).toBeEnabled();
  await expectNoExercises('Rutina A');
});

it('shows an error and a retry when the exercise cannot be loaded', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12', weight: '20' }]);
  const exercise = await screen.findByRole('button', { name: 'Press de banca, 1 serie' });

  runOnDatabase('ALTER TABLE planned_sets RENAME TO unreachable_sets');
  await fireEvent.press(exercise);
  expect(await screen.findByText('No se pudo cargar el ejercicio.')).toBeOnTheScreen();

  runOnDatabase('ALTER TABLE unreachable_sets RENAME TO planned_sets');
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await screen.findByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
  expect(savedSets()).toEqual([['1', '12', '20', 'kg']]);
  expect(screen.queryByText('No se pudo cargar el ejercicio.')).not.toBeOnTheScreen();
});

it('shows an error and a retry when the exercises of a routine cannot be loaded', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }]);
  await fireEvent.press(await screen.findByRole('button', { name: 'Volver' }));

  runOnDatabase('ALTER TABLE planned_sets RENAME TO unreachable_sets');
  await openEditor('Rutina A');
  expect(await screen.findByText('No se pudieron cargar los ejercicios.')).toBeOnTheScreen();

  runOnDatabase('ALTER TABLE unreachable_sets RENAME TO planned_sets');
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await screen.findByText('Press de banca')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron cargar los ejercicios.')).not.toBeOnTheScreen();
});

it('stays on the sets until saving ends', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([{ reps: '12' }]);

  const resumeQueries = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();

  await act(async () => resumeQueries());
  expect(await screen.findByRole('header', { name: 'Editar rutina' })).toBeOnTheScreen();
  expect(await screen.findAllByText('Press de banca')).toHaveLength(1);
});

it('accepts a weight without its leading zero', async () => {
  await openNewRoutine('Rutina A');

  await addExercise('Elevaciones', [
    { reps: '12', weight: ',5' },
    { reps: '10', weight: '.25' },
  ]);

  await openExercise('Elevaciones');
  expect(savedSets()).toEqual([
    ['1', '12', '0,5', 'kg'],
    ['2', '10', '0,25', 'kg'],
  ]);
});

it('does not save an exercise into a routine that does not exist', async () => {
  await renderRouter('./app', { initialUrl: '/routines/missing/exercises/new' });
  await fillName('Press de banca');
  await fillSets([{ reps: '12' }]);

  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));

  expect(
    await screen.findByText('No se pudo guardar el ejercicio. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  runOnDatabase(`
    INSERT INTO routines (id, name, created_at, updated_at)
    VALUES ('missing', 'Rutina A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
  `);
  await expectNoExercises('Rutina A');
});

it('keeps the sets when going back to correct the name', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Pres de banca');
  await fillSets([
    { reps: '12', weight: '45' },
    { reps: '10', weight: '50' },
  ]);
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(await screen.findByDisplayValue('Pres de banca')).toBeOnTheScreen();
  await fillName('Press de banca');

  expect(repsInput(1)).toHaveDisplayValue('12');
  expect(screen.getByLabelText('Peso en lb, serie 1')).toHaveDisplayValue('45');
  expect(repsInput(2)).toHaveDisplayValue('10');
  expect(screen.getByLabelText('Peso en lb, serie 2')).toHaveDisplayValue('50');
  await saveSets();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '45', 'lb'],
    ['2', '10', '50', 'lb'],
  ]);
});

it('discards the exercise when leaving the name', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([{ reps: '12', weight: '45' }, { reps: '10' }]);
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Agregar ejercicio' });
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Agregar ejercicio' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear ejercicio nuevo' }));
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  expect(screen.getByLabelText('Nombre')).toHaveDisplayValue('');
  await fillName('Aperturas');

  expect(repsInput(1)).toHaveDisplayValue('');
  expect(screen.getByLabelText('Peso en kg, serie 1')).toHaveDisplayValue('');
  expect(screen.queryByLabelText('Repeticiones, serie 2')).not.toBeOnTheScreen();
  await expectNoExercises('Rutina A');
});

it('keeps the name exactly as written', async () => {
  await openNewRoutine('Rutina 50%20');
  await openSets('Curl 50%20 reps');
  expect(screen.getByRole('header', { name: 'Rutina 50%20' })).toBeOnTheScreen();
  await fillSets([{ reps: '12' }]);
  await saveSets();

  expect(await screen.findByText('Curl 50%20 reps')).toBeOnTheScreen();
  await openExercise('Curl 50%20 reps');
  expect(screen.getByRole('header', { name: 'Rutina 50%20' })).toBeOnTheScreen();
});

it('asks for the name first when the sets are opened from a link', async () => {
  await renderRouter('./app', { initialUrl: '/routines/1/exercises/new/sets' });

  expect(await screen.findByRole('header', { name: 'Nuevo ejercicio' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Listo' })).not.toBeOnTheScreen();
});

it('does not show an old save error after going back to the name', async () => {
  const message = 'No se pudo guardar el ejercicio. Inténtalo de nuevo.';
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([{ reps: '12', weight: '45' }]);
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  runOnDatabase(`
    CREATE TRIGGER reject_sets BEFORE INSERT ON planned_sets
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  expect(await screen.findByText(message)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await fillName('Press de banca');

  expect(screen.queryByText(message)).not.toBeOnTheScreen();
  expect(repsInput(1)).toHaveDisplayValue('12');
  expect(screen.getByLabelText('Peso en lb, serie 1')).toHaveDisplayValue('45');
});

it('backs up an exercise with its sets after creating it', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([{ reps: '12', weight: '22,5' }, { reps: '10' }]);
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));

  await saveSets();

  await waitFor(() =>
    expect(serverExercises).toEqual([expect.objectContaining({ name: 'Press de banca' })]),
  );
  expect(serverRoutineExercises).toEqual([
    expect.objectContaining({
      routine_id: serverRoutines[0].id,
      exercise_id: serverExercises[0].id,
      position: 1,
    }),
  ]);
  const routineExerciseId = serverRoutineExercises[0].id;
  expect(serverPlannedSets).toEqual([
    expect.objectContaining({
      routine_exercise_id: routineExerciseId,
      position: 1,
      reps: 12,
      weight: 22.5,
      weight_unit: 'lb',
    }),
    expect.objectContaining({
      routine_exercise_id: routineExerciseId,
      position: 2,
      reps: 10,
      weight: null,
      weight_unit: 'lb',
    }),
  ]);
});

it('backs up an offline exercise once when the connection returns', async () => {
  await openNewRoutine('Rutina A');
  await waitFor(() => expect(serverRoutines).toHaveLength(1));
  const recoverConnection = await goOffline();
  await addExercise('Press de banca', [{ reps: '12' }, { reps: '10' }]);
  await screen.findByText('Press de banca');
  expect(serverExercises).toEqual([]);
  const uploadsWhileOffline = listUploads().length;

  await recoverConnection();
  await act(async () => jest.advanceTimersByTimeAsync(60_000));

  expect(serverExercises).toEqual([expect.objectContaining({ name: 'Press de banca' })]);
  expect(serverRoutineExercises).toHaveLength(1);
  expect(serverPlannedSets.map(({ reps }) => reps)).toEqual([12, 10]);
  expect(listUploads().length - uploadsWhileOffline).toBe(1);
});

it('backs up exercises created before this version', async () => {
  startWithExercisesOnlyOnThePhone();
  serverRoutines.push(backedUpRoutine);

  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  await waitFor(() => expect(serverExercises).not.toEqual([]));
  await act(async () => leaveAndReturnToApp());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(serverExercises).toEqual([expect.objectContaining({ id: '2', name: 'Press de banca' })]);
  expect(serverRoutineExercises).toEqual([
    expect.objectContaining({ routine_id: '1', exercise_id: '2', position: 1 }),
  ]);
  expect(serverPlannedSets).toEqual([
    expect.objectContaining({
      routine_exercise_id: '3',
      position: 1,
      reps: 12,
      weight: 22.5,
      weight_unit: 'lb',
    }),
    expect.objectContaining({
      routine_exercise_id: '3',
      position: 2,
      reps: 10,
      weight: null,
      weight_unit: 'lb',
    }),
  ]);
  expect(listUploads()).toHaveLength(1);
});

it('keeps pending routine changes when updating from the previous version', async () => {
  startWithExercisesOnlyOnThePhone();
  runOnDatabase("INSERT INTO outbox (routine_id) VALUES ('1')");

  await renderRouter('./app', { initialUrl: '/' });

  await screen.findByText('Rutina A');
  await waitFor(() =>
    expect(serverRoutines).toEqual([expect.objectContaining({ id: '1', name: 'Rutina A' })]),
  );
  expect(serverRoutineExercises).toEqual([expect.objectContaining({ routine_id: '1' })]);
});

it('does not duplicate an exercise when the reply to its upload was lost', async () => {
  await openNewRoutine('Rutina A');
  await waitFor(() => expect(serverRoutines).toHaveLength(1));
  const recoverReplies = loseReplies();
  await addExercise('Press de banca', [{ reps: '12' }, { reps: '10' }]);
  await waitFor(() => expect(serverExercises).toHaveLength(1));
  const uploadsWithoutReply = listUploads().length;

  recoverReplies();
  await act(async () => leaveAndReturnToApp());
  await waitFor(() => expect(listUploads()).toHaveLength(uploadsWithoutReply + 1));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(serverExercises).toEqual([expect.objectContaining({ name: 'Press de banca' })]);
  expect(serverRoutineExercises).toHaveLength(1);
  expect(serverPlannedSets.map(({ reps }) => reps)).toEqual([12, 10]);
});

it('does not keep an exercise that could not be added to the outbox', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([{ reps: '12' }]);
  runOnDatabase(`
    CREATE TRIGGER reject_entries BEFORE INSERT ON outbox WHEN NEW.table_name = 'planned_sets'
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));

  expect(
    await screen.findByText('No se pudo guardar el ejercicio. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  await expectNoExercises('Rutina A');
  expect(serverExercises).toEqual([]);
});

it('recovers the exercises of each routine with their order and sets on another device', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12', weight: '22,5' }, { reps: '10' }]);
  await addExercise('Aperturas', [{ reps: '15' }]);
  await fireEvent.press(await screen.findByRole('button', { name: 'Volver' }));
  await createRoutine('Rutina B');
  await openSets('Fondos');
  await fillSets([
    { reps: '8', weight: '45' },
    { reps: '6', weight: '50' },
  ]);
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  await saveSets();
  await waitFor(() => expect(serverPlannedSets).toHaveLength(5));

  await signInOnAnotherDevice();

  await openEditor('Rutina A');
  await screen.findByText('Press de banca');
  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas']);
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'kg'],
    ['2', '10', '', 'kg'],
  ]);
  await reopenRoutine('Rutina B');
  await screen.findByText('Fondos');
  expect(exerciseNames()).toEqual(['Fondos']);
  await openExercise('Fondos');
  expect(savedSets()).toEqual([
    ['1', '8', '45', 'lb'],
    ['2', '6', '50', 'lb'],
  ]);
});

it('recovers a backup that includes a deleted routine with exercises', async () => {
  serverRoutines.push(
    { ...backedUpRoutine, deleted_at: '2026-01-02T00:00:00.000Z' },
    { ...backedUpRoutine, id: '5', name: 'Rutina B' },
  );
  backUpExercise('1');

  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Rutina B')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();
});

it('keeps exercises added on the phone when signing in again', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(1));
  const recoverConnection = await goOffline();
  await addExercise('Aperturas', [{ reps: '15' }, { reps: '10' }]);
  await screen.findByText('Aperturas');
  await screen.unmount();

  await recoverConnection();
  // The download ends first, so it still misses the new exercise.
  const resumeUploads = pauseUploads();
  startWithRejectedSession();
  await renderRouter('./app', { initialUrl: '/' });
  await signIn();
  // The second one was refused with the rejected session.
  await waitFor(() => expect(countDownloads()).toBe(3));
  await openEditor('Rutina A');
  await screen.findByText('Aperturas');
  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas']);
  expect(screen.getByText('2 series')).toBeOnTheScreen();

  await act(async () => resumeUploads());
  await waitFor(() =>
    expect(serverExercises.map(({ name }) => name)).toEqual(['Press de banca', 'Aperturas']),
  );
  expect(serverPlannedSets.map(({ reps }) => reps)).toEqual([12, 15, 10]);
});

it('shows no routines until their exercises are recovered too', async () => {
  serverRoutines.push(backedUpRoutine);
  backUpExercise('1');
  const resumeServer = pauseServer();
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Recuperando tus rutinas…')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();

  await act(async () => resumeServer());
  await openEditor('Rutina A');
  expect(await screen.findByText('Press de banca')).toBeOnTheScreen();
  expect(countDownloads()).toBe(1);
});

it('saves nothing when the recovery fails halfway, and recovers everything after retrying', async () => {
  serverRoutines.push(backedUpRoutine);
  backUpExercise('1');
  const resumeServer = pauseServer();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Recuperando tus rutinas…');
  runOnDatabase(`
    CREATE TRIGGER interrupt_recovery BEFORE INSERT ON planned_sets
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);
  await act(async () => resumeServer());

  expect(await screen.findByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();

  runOnDatabase('DROP TRIGGER interrupt_recovery');
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['1', '12', '20', 'kg']]);
});

it('shows the changed sets of an exercise, also after reopening the app', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
  ]);
  const changedSets = [
    ['1', '12', '22,5', 'kg'],
    ['2', '6', '', 'kg'],
  ];

  await openExercise('Press de banca');
  await fireEvent.changeText(weightInput(1), '22,5');
  await fireEvent.changeText(repsInput(2), '6');
  await fireEvent.changeText(weightInput(2), '');
  await saveSets();

  await openExercise('Press de banca');
  expect(savedSets()).toEqual(changedSets);
  await reopenRoutine('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual(changedSets);
});

it('adds and removes sets of a saved exercise', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
    { reps: '8', weight: '30' },
  ]);

  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.changeText(repsInput(3), '6');
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.changeText(weightInput(4), '35');
  await saveSets();

  expect(await screen.findByText('4 series')).toBeOnTheScreen();
  await reopenRoutine('Rutina A');
  expect(await screen.findByText('4 series')).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '8', '30', 'kg'],
    ['3', '6', '30', 'kg'],
    ['4', '6', '35', 'kg'],
  ]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(5));
  const activeSets = serverPlannedSets
    .filter((set) => set.deleted_at === null)
    .sort((first, second) => first.position - second.position);
  expect(new Set(activeSets.map(({ position }) => position)).size).toBe(4);
  expect(activeSets.map(({ reps, weight }) => [reps, weight])).toEqual([
    [12, 20],
    [8, 30],
    [6, 30],
    [6, 35],
  ]);
});

it('changes the weight unit without converting the weights', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12', weight: '22,5' }, { reps: '10' }]);

  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  await saveSets();

  await reopenRoutine('Rutina A');
  await openExercise('Press de banca');
  expect(screen.getByRole('radio', { name: 'lb' })).toBeChecked();
  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'lb'],
    ['2', '10', '', 'lb'],
  ]);
});

it('gives every set the values of the first one', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([{ reps: '12', weight: '20' }]);
  expect(screen.queryByRole('button', { name: 'Igualar todas' })).not.toBeOnTheScreen();
  await fillSets([
    { reps: '12', weight: '20' },
    { reps: '', weight: '25' },
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await screen.findByText('Escribe repeticiones entre 1 y 999.');

  await fireEvent.press(screen.getByRole('button', { name: 'Igualar todas' }));

  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '12', '20', 'kg'],
  ]);
  await waitFor(() =>
    expect(screen.queryByText('Escribe repeticiones entre 1 y 999.')).not.toBeOnTheScreen(),
  );
  await saveSets();

  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.changeText(repsInput(1), '8');
  await fireEvent.changeText(weightInput(1), '');
  await fireEvent.press(screen.getByRole('button', { name: 'Igualar todas' }));
  await saveSets();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '8', '', 'kg'],
    ['2', '8', '', 'kg'],
    ['3', '8', '', 'kg'],
  ]);
});

it('restores a removed set in its place with its values', async () => {
  await openNewRoutine('Rutina A');
  await openSets('Press de banca');
  await fillSets([
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
    { reps: '8', weight: '30' },
  ]);
  const allSets = [
    ['1', '12', '20', 'kg'],
    ['2', '10', '25', 'kg'],
    ['3', '8', '30', 'kg'],
  ];
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  expect(screen.getByText('Serie 2 quitada')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));
  expect(savedSets()).toEqual(allSets);
  expect(screen.queryByText('Serie 2 quitada')).not.toBeOnTheScreen();
  await saveSets();

  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(1), '15');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 3' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));
  expect(screen.queryByText('Serie 3 quitada')).not.toBeOnTheScreen();
  expect(screen.getByText('Serie 1 quitada')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));
  await saveSets();

  await reopenRoutine('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '15', '20', 'kg'],
    ['2', '10', '25', 'kg'],
  ]);
});

it('restores a removed set in the unit chosen meanwhile', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
  ]);
  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));

  const setsInPounds = [
    ['1', '12', '20', 'lb'],
    ['2', '10', '25', 'lb'],
  ];
  expect(savedSets()).toEqual(setsInPounds);
  expect(screen.getByRole('radio', { name: 'lb' })).toBeChecked();
  await saveSets();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual(setsInPounds);
});

it('discards the changes when leaving without saving', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12', weight: '20' }, { reps: '10' }]);

  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(1), '8');
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

  await screen.findByRole('header', { name: 'Editar rutina' });
  expect(await screen.findByText('2 series')).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '10', '', 'kg'],
  ]);
});

it('does not save invalid sets of a saved exercise', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12', weight: '20' }]);

  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(1), '0');
  await fireEvent.changeText(weightInput(1), '1000');
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  expect(await screen.findByText('Escribe repeticiones entre 1 y 999.')).toBeOnTheScreen();
  expect(
    screen.getByText('Escribe un peso entre 0,01 y 999,99, o déjalo vacío.'),
  ).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  expect(await screen.findByText('Agrega al menos una serie.')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();

  await reopenRoutine('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['1', '12', '20', 'kg']]);
});

it('keeps the changes and saves nothing when saving them fails halfway', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
    { reps: '8', weight: '30' },
  ]);
  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 3' }));
  await fireEvent.changeText(repsInput(1), '15');
  await fireEvent.changeText(repsInput(2), '6');
  const changedSets = [
    ['1', '15', '20', 'lb'],
    ['2', '6', '25', 'lb'],
  ];
  runOnDatabase(`
    CREATE TRIGGER reject_second_set BEFORE UPDATE ON planned_sets
    WHEN NEW.position = 2 AND NEW.deleted_at IS NULL
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));

  expect(
    await screen.findByText('No se pudo guardar el ejercicio. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(savedSets()).toEqual(changedSets);
  await screen.unmount();
  runOnDatabase('DROP TRIGGER reject_second_set');
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '10', '25', 'kg'],
    ['3', '8', '30', 'kg'],
  ]);
});

it('backs up offline set changes when the connection returns', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
    { reps: '8', weight: '30' },
  ]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(3));
  const recoverConnection = await goOffline();

  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  await fireEvent.changeText(repsInput(2), '6');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 3' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.changeText(weightInput(3), '');
  await saveSets();
  await recoverConnection();
  await waitFor(() => expect(serverPlannedSets).toHaveLength(4));

  const inPounds = { weight_unit: 'lb', deleted_at: null };
  expect(serverPlannedSets).toEqual([
    expect.objectContaining({ position: 1, reps: 12, weight: 20, ...inPounds }),
    expect.objectContaining({ position: 2, reps: 6, weight: 25, ...inPounds }),
    expect.objectContaining({ reps: 8, weight: 30, deleted_at: expect.any(String) }),
    expect.objectContaining({ position: 3, reps: 6, weight: null, ...inPounds }),
  ]);
  // The unit changed in every set, also in the one without other changes.
  const uploadedSetIds = lastUpload().planned_sets.map(({ id }) => id);
  expect(uploadedSetIds.sort()).toEqual(serverPlannedSets.map(({ id }) => id).sort());
});

it('does not record a change when no set was edited', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12', weight: '22,5' }, { reps: '10' }]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(2));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  const uploads = listUploads().length;

  await openExercise('Press de banca');
  await saveSets();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(listUploads()).toHaveLength(uploads);
});

it('removes an exercise from the routine, also after reopening the app', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }]);
  await addExercise('Aperturas', [{ reps: '15' }]);

  await removeExercise('Press de banca');

  await waitFor(() => expect(exerciseNames()).toEqual(['Aperturas']));
  await reopenRoutine('Rutina A');
  await screen.findByText('Aperturas');
  expect(exerciseNames()).toEqual(['Aperturas']);
});

it('restores a removed exercise in its place with its sets', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }]);
  await addExercise('Aperturas', [
    { reps: '15', weight: '10' },
    { reps: '12', weight: '12,5' },
    { reps: '8' },
  ]);
  await addExercise('Fondos', [{ reps: '10' }]);
  await openExercise('Aperturas');
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Más descanso' }));
  await saveSets();
  const restoredSets = [
    ['1', '12', '12,5', 'lb'],
    ['2', '8', '', 'lb'],
  ];

  await openExercise('Aperturas');
  await fireEvent.changeText(repsInput(1), '99');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar ejercicio' }));
  expect(await screen.findByText('Aperturas quitado')).toBeOnTheScreen();
  await waitFor(() => expect(exerciseNames()).toEqual(['Press de banca', 'Fondos']));
  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));

  await waitFor(() => expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos']));
  expect(screen.queryByText('Aperturas quitado')).not.toBeOnTheScreen();
  await openExercise('Aperturas');
  expect(savedSets()).toEqual(restoredSets);
  expect(screen.getByText('1:30')).toBeOnTheScreen();
  await reopenRoutine('Rutina A');
  await screen.findByText('Aperturas');
  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos']);
  await openExercise('Aperturas');
  expect(savedSets()).toEqual(restoredSets);
  expect(screen.getByText('1:30')).toBeOnTheScreen();
});

it('hides the undo message after a few seconds', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }, { reps: '10' }]);
  await addExercise('Aperturas', [{ reps: '15' }]);
  await addExercise('Fondos', [{ reps: '10' }]);

  await removeExercise('Press de banca');
  await screen.findByText('Press de banca quitado');
  await act(async () => jest.advanceTimersByTimeAsync(4_000));
  await removeExercise('Aperturas');
  await screen.findByText('Aperturas quitado');
  expect(screen.queryByText('Press de banca quitado')).not.toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(5_000));
  expect(screen.getByText('Aperturas quitado')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(screen.queryByText('Aperturas quitado')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeOnTheScreen();

  await removeExercise('Fondos');
  await screen.findByText('Fondos quitado');
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar ejercicio' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear ejercicio nuevo' }));
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Agregar ejercicio' });
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await act(async () => jest.advanceTimersByTimeAsync(100));
  expect(screen.queryByText('Fondos quitado')).not.toBeOnTheScreen();

  await openSets('Remo');
  await fillSets([{ reps: '12' }, { reps: '10' }]);
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  expect(screen.getByText('Serie 2 quitada')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(6_000));
  expect(screen.queryByText('Serie 2 quitada')).not.toBeOnTheScreen();
});

it('keeps the exercise and shows an error when removing it fails', async () => {
  const message = 'No se pudo quitar el ejercicio. Inténtalo de nuevo.';
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }]);
  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(1), '8');
  runOnDatabase(`
    CREATE TRIGGER reject_entries BEFORE INSERT ON outbox
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await fireEvent.press(screen.getByRole('button', { name: 'Quitar ejercicio' }));

  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
  expect(savedSets()).toEqual([['1', '8', '', 'kg']]);
  await screen.unmount();
  runOnDatabase('DROP TRIGGER reject_entries');
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['1', '12', '', 'kg']]);

  await fireEvent.changeText(repsInput(1), '8');
  const resumeQueries = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar ejercicio' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
  await act(async () => resumeQueries());
  expect(await screen.findByText('Press de banca quitado')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Editar rutina' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['1', '12', '', 'kg']]);

  const resumeSaving = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar ejercicio' }));
  await act(async () => resumeSaving());
  await screen.findByRole('header', { name: 'Editar rutina' });
  await act(async () => jest.advanceTimersByTimeAsync(100));
  expect(screen.queryByText('Press de banca quitado')).not.toBeOnTheScreen();
  expect(screen.getByText('Press de banca')).toBeOnTheScreen();
});

it('keeps the undo and shows an error when restoring fails', async () => {
  const message = 'No se pudo deshacer. Inténtalo de nuevo.';
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }, { reps: '10' }]);
  await removeExercise('Press de banca');
  await screen.findByText('Press de banca quitado');
  runOnDatabase(`
    CREATE TRIGGER reject_second_set BEFORE INSERT ON planned_sets WHEN NEW.position = 2
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));

  expect(await screen.findByText(message)).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(10_000));
  expect(screen.getByText(message)).toBeOnTheScreen();
  expect(screen.getByText('Press de banca quitado')).toBeOnTheScreen();
  expect(screen.queryByText(/ series?$/)).not.toBeOnTheScreen();

  runOnDatabase('DROP TRIGGER reject_second_set');
  const undoButton = screen.getByRole('button', { name: 'Deshacer' });
  const resumeQueries = pauseQueries();
  await fireEvent.press(undoButton);
  await fireEvent.press(undoButton);
  await act(async () => jest.advanceTimersByTimeAsync(10_000));
  await act(async () => resumeQueries());
  expect(await screen.findByText('2 series')).toBeOnTheScreen();
  expect(screen.queryByText(message)).not.toBeOnTheScreen();
  expect(screen.queryByText('Press de banca quitado')).not.toBeOnTheScreen();
  await reopenRoutine('Rutina A');
  expect(await screen.findAllByText('Press de banca')).toHaveLength(1);
});

it('backs up a removed exercise', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }]);
  await addExercise('Aperturas', [{ reps: '15' }]);
  await waitFor(() => expect(serverRoutineExercises).toHaveLength(2));
  const recoverConnection = await goOffline();
  await removeExercise('Press de banca');
  await screen.findByText('Press de banca quitado');
  expect(serverRoutineExercises).toEqual([
    expect.objectContaining({ deleted_at: null }),
    expect.objectContaining({ deleted_at: null }),
  ]);

  await recoverConnection();

  await waitFor(() =>
    expect(serverRoutineExercises).toEqual([
      expect.objectContaining({ position: 1, deleted_at: expect.any(String) }),
      expect.objectContaining({ position: 2, deleted_at: null }),
    ]),
  );
  expect(lastUpload()).toEqual({
    routines: [],
    exercises: [],
    routine_exercises: [expect.objectContaining({ id: serverRoutineExercises[0].id })],
    planned_sets: [],
    workouts: [],
    workout_exercises: [],
    workout_sets: [],
    workout_incidents: [],
  });
  await signInOnAnotherDevice();
  await openEditor('Rutina A');
  await screen.findByText('Aperturas');
  expect(exerciseNames()).toEqual(['Aperturas']);
});

it('restores an exercise whose removal was already backed up', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12', weight: '20' }, { reps: '10' }]);
  await addExercise('Aperturas', [{ reps: '15' }]);
  await removeExercise('Press de banca');
  await screen.findByText('Press de banca quitado');
  await waitFor(() =>
    expect(serverRoutineExercises[0]).toMatchObject({ deleted_at: expect.any(String) }),
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));
  await waitFor(() => expect(serverPlannedSets).toHaveLength(5));

  await signInOnAnotherDevice();
  await openEditor('Rutina A');
  await screen.findByText('Press de banca');
  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas']);
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '10', '', 'kg'],
  ]);
});

it('recovers changed sets without the removed ones on another device', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
    { reps: '8', weight: '30' },
  ]);
  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));
  await fireEvent.changeText(repsInput(2), '6');
  await saveSets();
  await waitFor(() =>
    expect(serverPlannedSets.filter((set) => set.deleted_at === null)).toHaveLength(2),
  );

  await signInOnAnotherDevice();

  await openEditor('Rutina A');
  expect(await screen.findByText('2 series')).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '10', '25', 'lb'],
    ['2', '6', '30', 'lb'],
  ]);
});

it('applies changes made elsewhere when signing in again', async () => {
  const laterDate = '2100-01-01T00:00:00.000Z';
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
    { reps: '8', weight: '30' },
    { reps: '6', weight: '35' },
  ]);
  await addExercise('Aperturas', [{ reps: '15' }]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(5));
  const recoverConnection = await goOffline();
  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(3), '7');
  await saveSets();
  await screen.unmount();
  const [, flyes] = serverRoutineExercises;
  const [firstSet, secondSet, thirdSet, fourthSet] = serverPlannedSets;
  Object.assign(flyes, { updated_at: laterDate, deleted_at: laterDate });
  Object.assign(firstSet, { updated_at: laterDate, deleted_at: laterDate });
  Object.assign(secondSet, {
    position: 4,
    reps: 5,
    weight: null,
    weight_unit: 'lb',
    updated_at: laterDate,
  });
  Object.assign(fourthSet, { position: 2, weight_unit: 'lb', updated_at: laterDate });
  // An older version does not replace the one on the phone.
  Object.assign(thirdSet, { reps: 1, weight_unit: 'lb', updated_at: firstDate });

  await recoverConnection();
  // The download ends first, so it still misses the change made on the phone.
  pauseUploads();
  startWithRejectedSession();
  await renderRouter('./app', { initialUrl: '/' });
  await signIn();
  // The second one was refused with the rejected session.
  await waitFor(() => expect(countDownloads()).toBe(3));

  await openEditor('Rutina A');
  await screen.findByText('Press de banca');
  expect(exerciseNames()).toEqual(['Press de banca']);
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '6', '35', 'lb'],
    ['2', '7', '30', 'kg'],
    ['3', '5', '', 'lb'],
  ]);
});

it('keeps the exercises when updating from the previous version', async () => {
  startWithExercisesThatCannotChange();
  serverRoutines.push(backedUpRoutine);

  await renderRouter('./app', { initialUrl: '/' });

  await openEditor('Rutina A');
  expect(await screen.findByText('2 series')).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'lb'],
    ['2', '10', '', 'lb'],
  ]);
  // What was waiting to be backed up when the app was updated.
  await waitFor(() =>
    expect(serverPlannedSets).toEqual([
      expect.objectContaining({ id: '4', reps: 12, weight: 22.5, deleted_at: null }),
      expect.objectContaining({ id: '5', reps: 10, weight: null, deleted_at: null }),
    ]),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));
  await saveSets();
  expect(await screen.findByText('1 serie')).toBeOnTheScreen();
  await removeExercise('Press de banca');
  await waitFor(() => expect(screen.queryByText('Press de banca')).not.toBeOnTheScreen());
});

it('keeps the unit of each weight when updating from the previous version', async () => {
  startWithUnitPerExercise();
  const recoverConnection = await goOffline();
  await renderRouter('./app', { initialUrl: '/' });

  const setsInPounds = [
    ['1', '12', '22,5', 'lb'],
    ['2', '10', '', 'lb'],
  ];
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual(setsInPounds);
  await reopenRoutine('Rutina A');
  await openExercise('Aperturas');
  expect(savedSets()).toEqual([['1', '15', '10', 'kg']]);

  // Its cursor is ahead of every change, but this version downloads everything once more.
  serverRoutines.push({ ...backedUpRoutine, id: '9', name: 'Rutina B' });
  await recoverConnection();
  await reopenRoutine('Rutina B');
  await reopenRoutine('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual(setsInPounds);
});

it('uploads a unit change that was pending when updating', async () => {
  startWithUnitPerExercise();
  runOnDatabase(`
    UPDATE routine_exercises SET updated_at = '2026-01-03T00:00:00.000Z' WHERE id = '3';
    UPDATE planned_sets SET updated_at = '2026-01-04T00:00:00.000Z' WHERE id = '5';
    INSERT INTO outbox (table_name, row_id) VALUES ('routine_exercises', '3');
  `);
  backUpExercisesInKilograms();
  // Saved on another device before the unit changed here.
  serverPlannedSets[0].updated_at = '2026-01-02T12:00:00.000Z';
  // Changed after the unit, when the clock of the phone was ahead.
  serverPlannedSets[1].updated_at = '2026-01-04T00:00:00.000Z';

  await renderRouter('./app', { initialUrl: '/' });

  await screen.findByText('Rutina A');
  await waitFor(() =>
    expect(serverPlannedSets).toEqual([
      expect.objectContaining({ id: '4', weight: 22.5, weight_unit: 'lb' }),
      expect.objectContaining({ id: '5', weight: null, weight_unit: 'lb' }),
      expect.objectContaining({ id: '8', weight: 10, weight_unit: 'kg' }),
    ]),
  );
  // Only the exercise with the pending change is uploaded.
  expect(
    lastUpload()
      .planned_sets.map(({ id }) => id)
      .sort(),
  ).toEqual(['4', '5']);
  await openEditor('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '22,5', 'lb'],
    ['2', '10', '', 'lb'],
  ]);
});

it('keeps a set from another device that arrives while the exercise is open', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12', weight: '20' }, { reps: '10' }]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(2));
  const finishRecovery = await reopenDuringRecovery('Rutina A');
  await openExercise('Press de banca');
  serverPlannedSets.push({
    ...serverPlannedSets[1],
    id: 'set-from-another-device',
    position: 3,
    reps: 5,
    weight: 40,
  });
  await finishRecovery();
  expect(savedSets()).toHaveLength(3);

  await saveSets();

  expect(await screen.findByText('3 series')).toBeOnTheScreen();
  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.changeText(repsInput(4), '4');
  await saveSets();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '12', '20', 'kg'],
    ['2', '10', '', 'kg'],
    ['3', '5', '40', 'kg'],
    ['4', '4', '40', 'kg'],
  ]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(4));
  expect(serverPlannedSets.map((set) => set.deleted_at)).toEqual([null, null, null, null]);
});

it('does not overwrite values from another device that were not edited', async () => {
  const laterDate = '2100-01-01T00:00:00.000Z';
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
    { reps: '8', weight: '30' },
  ]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(3));
  const finishRecovery = await reopenDuringRecovery('Rutina A');
  await openExercise('Press de banca');
  const changeInPounds = { weight_unit: 'lb', updated_at: laterDate };
  Object.assign(serverPlannedSets[0], changeInPounds);
  Object.assign(serverPlannedSets[1], { reps: 5, ...changeInPounds });
  Object.assign(serverPlannedSets[2], { weight: 45, ...changeInPounds });
  await finishRecovery();

  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));
  await fireEvent.changeText(repsInput(2), '6');
  await saveSets();

  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['1', '5', '25', 'lb'],
    ['2', '6', '45', 'lb'],
  ]);
  await waitFor(() => expect(serverPlannedSets[2]).toMatchObject({ reps: 6, weight: 45 }));
  expect(serverPlannedSets[1]).toMatchObject({ reps: 5, weight: 25, deleted_at: null });
  expect(serverPlannedSets.map((set) => set.weight_unit)).toEqual(['lb', 'lb', 'lb']);
});

it('lists an exercise whose sets were all removed, to add sets or remove it', async () => {
  serverRoutines.push(backedUpRoutine);
  backUpExercise('1');
  serverPlannedSets[0].deleted_at = firstDate;
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor('Rutina A');

  expect(await screen.findByText('0 series')).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(screen.queryByLabelText('Repeticiones, serie 1')).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  await fireEvent.changeText(repsInput(1), '8');
  await saveSets();
  expect(await screen.findByText('1 serie')).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['1', '8', '', 'kg']]);

  await screen.unmount();
  runOnDatabase(`UPDATE planned_sets SET deleted_at = '${firstDate}'`);
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor('Rutina A');
  await screen.findByText('0 series');
  await removeExercise('Press de banca');
  expect(await screen.findByText('Press de banca quitado')).toBeOnTheScreen();
  await waitFor(() => expect(screen.queryByText('0 series')).not.toBeOnTheScreen());
});

it('does not change the sets while they are being saved', async () => {
  await openNewRoutine('Rutina A');
  await addExercise('Press de banca', [{ reps: '12' }, { reps: '10' }, { reps: '8' }]);
  await openExercise('Press de banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 2' }));
  const setsBeingSaved = [
    ['1', '12', '', 'kg'],
    ['2', '8', '', 'kg'],
  ];
  runOnDatabase(`
    CREATE TRIGGER reject_entries BEFORE INSERT ON outbox
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  const resumeQueries = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));
  expect(savedSets()).toEqual(setsBeingSaved);
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));
  expect(savedSets()).toEqual(setsBeingSaved);
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
  expect(savedSets()).toEqual(setsBeingSaved);
  await fireEvent.press(screen.getByRole('button', { name: 'Igualar todas' }));
  expect(savedSets()).toEqual(setsBeingSaved);
  await fireEvent.press(screen.getByRole('radio', { name: 'lb' }));
  expect(savedSets()).toEqual(setsBeingSaved);
  await fireEvent.changeText(repsInput(1), '99');
  expect(savedSets()).toEqual(setsBeingSaved);
  await fireEvent.changeText(weightInput(1), '99');
  expect(savedSets()).toEqual(setsBeingSaved);
  await act(async () => jest.advanceTimersByTimeAsync(10_000));
  await act(async () => resumeQueries());

  await screen.findByText('No se pudo guardar el ejercicio. Inténtalo de nuevo.');
  await fireEvent.press(screen.getByRole('button', { name: 'Deshacer' }));
  expect(savedSets()).toEqual([
    ['1', '12', '', 'kg'],
    ['2', '10', '', 'kg'],
    ['3', '8', '', 'kg'],
  ]);
});

/** Turns on airplane mode, until the returned function is called. */
async function goOffline() {
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());

  return async () => {
    recoverRequests();
    await act(async () => reconnectNetwork());
  };
}

/** Leaves the device as the version without exercises did, with two routines already backed up. */
function startWithPreviousVersion() {
  runOnDatabase(`
    CREATE TABLE routines (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1,
      deleted_at TEXT
    );
    CREATE TABLE recoveries (completed_at TEXT NOT NULL);
    CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, routine_id TEXT NOT NULL);
    INSERT INTO recoveries (completed_at) VALUES ('2026-01-01T00:00:00.000Z');
    INSERT INTO routines (id, name, created_at, updated_at, is_available) VALUES
      ('1', 'Rutina A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', 1),
      ('2', 'Rutina B', '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z', 0);
    PRAGMA user_version = 4;
  `);
}

/** Leaves the device as the version that did not back up exercises did, with one of them. */
function startWithExercisesOnlyOnThePhone() {
  runOnDatabase(`
    CREATE TABLE routines (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1,
      deleted_at TEXT
    );
    CREATE TABLE recoveries (completed_at TEXT NOT NULL);
    CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, routine_id TEXT NOT NULL);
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
    INSERT INTO recoveries (completed_at) VALUES ('2026-01-01T00:00:00.000Z');
    INSERT INTO routines (id, name, created_at, updated_at)
      VALUES ('1', 'Rutina A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
    INSERT INTO exercises (id, name, created_at, updated_at)
      VALUES ('2', 'Press de banca', '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
    INSERT INTO routine_exercises
      (id, routine_id, exercise_id, position, weight_unit, created_at, updated_at)
      VALUES ('3', '1', '2', 1, 'lb', '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
    INSERT INTO planned_sets
      (id, routine_exercise_id, position, reps, weight, created_at, updated_at) VALUES
      ('4', '3', 1, 12, 22.5, '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z'),
      ('5', '3', 2, 10, NULL, '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
    PRAGMA user_version = 5;
  `);
}

/** Leaves the device as the version that only added exercises did, with one not backed up yet. */
function startWithExercisesThatCannotChange() {
  startWithExercisesOnlyOnThePhone();
  runOnDatabase(`
    ALTER TABLE outbox RENAME COLUMN routine_id TO row_id;
    ALTER TABLE outbox ADD COLUMN table_name TEXT NOT NULL DEFAULT 'routines';
    INSERT INTO outbox (table_name, row_id) VALUES
      ('exercises', '2'), ('routine_exercises', '3'), ('planned_sets', '4'), ('planned_sets', '5');
    PRAGMA user_version = 6;
  `);
}

/**
 * Leaves the device as the version with one unit per exercise did, with everything backed up: one
 * exercise in lb and another in kg.
 */
function startWithUnitPerExercise() {
  startWithExercisesThatCannotChange();
  runOnDatabase(`
    DELETE FROM outbox;
    ALTER TABLE routine_exercises ADD COLUMN deleted_at TEXT;
    ALTER TABLE planned_sets ADD COLUMN deleted_at TEXT;
    ALTER TABLE recoveries ADD COLUMN last_server_seq INTEGER NOT NULL DEFAULT 0;
    UPDATE recoveries SET last_server_seq = 1000000;
    INSERT INTO exercises (id, name, created_at, updated_at)
      VALUES ('6', 'Aperturas', '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
    INSERT INTO routine_exercises
      (id, routine_id, exercise_id, position, weight_unit, created_at, updated_at)
      VALUES ('7', '1', '6', 2, 'kg', '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
    INSERT INTO planned_sets
      (id, routine_exercise_id, position, reps, weight, created_at, updated_at)
      VALUES ('8', '7', 1, 15, 10, '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
    PRAGMA user_version = 8;
  `);
}

/** The same exercises in the backup, which gave each set the unit it knew: always kg. */
function backUpExercisesInKilograms() {
  const createdAt = '2026-01-02T00:00:00.000Z';
  const dates = { created_at: createdAt, updated_at: createdAt };
  const activeRow = { ...dates, deleted_at: null };
  const exerciseRow = { routine_id: '1', rest_seconds: null, ...activeRow };
  serverRoutines.push(backedUpRoutine);
  serverExercises.push(
    { id: '2', name: 'Press de banca', type: 'reps', ...dates },
    { id: '6', name: 'Aperturas', type: 'reps', ...dates },
  );
  serverRoutineExercises.push(
    { id: '3', exercise_id: '2', position: 1, ...exerciseRow },
    { id: '7', exercise_id: '6', position: 2, ...exerciseRow },
  );
  const setRow = {
    duration_seconds: null,
    is_to_failure: false,
    weight_unit: 'kg',
    ...activeRow,
  };
  serverPlannedSets.push(
    { id: '4', routine_exercise_id: '3', position: 1, reps: 12, weight: 22.5, ...setRow },
    { id: '5', routine_exercise_id: '3', position: 2, reps: 10, weight: null, ...setRow },
    { id: '8', routine_exercise_id: '7', position: 1, reps: 15, weight: 10, ...setRow },
  );
}

/** Leaves one exercise with one set in the backup of that routine. */
function backUpExercise(routineId: string) {
  const dates = { created_at: firstDate, updated_at: firstDate };
  serverExercises.push({ id: '2', name: 'Press de banca', type: 'reps', ...dates });
  serverRoutineExercises.push({
    id: '3',
    routine_id: routineId,
    exercise_id: '2',
    position: 1,
    rest_seconds: null,
    deleted_at: null,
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
    deleted_at: null,
    ...dates,
  });
}

async function signInOnAnotherDevice() {
  await screen.unmount();
  startWithEmptyDatabase();
  startSignedOut();
  await renderRouter('./app', { initialUrl: '/' });
  await signIn();
}

async function signIn() {
  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
}

async function openNewRoutine(name: string) {
  await renderRouter('./app', { initialUrl: '/' });
  await createRoutine(name);
}

async function createRoutine(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  await openEditor(name);
}

async function reopenRoutine(name: string) {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor(name);
}

/** Opens the routine while the app downloads everything again, until the returned function is called. */
async function reopenDuringRecovery(name: string) {
  await screen.unmount();
  runOnDatabase('DELETE FROM recoveries');
  const downloads = countDownloads();
  const resumeServer = pauseServer();
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor(name);
  await waitFor(() => expect(countDownloads()).toBe(downloads + 1));

  return async () => {
    await act(async () => resumeServer());
    await act(async () => jest.advanceTimersByTimeAsync(1_000));
  };
}

async function openEditor(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: `Editar ${name}` }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await screen.findByDisplayValue(name);
}

async function addExercise(name: string, sets: SetValues[]) {
  await openSets(name);
  await fillSets(sets);
  await saveSets();
}

async function saveSets() {
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
}

async function openSets(exerciseName: string) {
  await fireEvent.press(await screen.findByRole('button', { name: 'Agregar ejercicio' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear ejercicio nuevo' }));
  await fillName(exerciseName);
}

async function fillName(exerciseName: string) {
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), exerciseName);
  await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
  await screen.findByRole('header', { name: exerciseName });
}

/** The screen opens with its first set. */
async function fillSets(sets: SetValues[]) {
  for (const [index, { reps, weight = '' }] of sets.entries()) {
    if (index > 0) await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
    await fireEvent.changeText(repsInput(index + 1), reps);
    await fireEvent.changeText(weightInput(index + 1), weight);
  }
}

function repsInput(position: number) {
  return screen.getByLabelText(`Repeticiones, serie ${position}`);
}

function weightInput(position: number) {
  return screen.getByLabelText(new RegExp(`^Peso en (kg|lb), serie ${position}$`));
}

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

async function removeExercise(name: string) {
  await openExercise(name);
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar ejercicio' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
}

/** The position, reps, weight and unit in the fields of each set. */
function savedSets() {
  return screen.getAllByLabelText(/^Repeticiones, serie \d+$/).map((reps, index) => {
    const weight = weightInput(index + 1);
    const [, unit, position] = /^Peso en (kg|lb), serie (\d+)$/.exec(
      weight.props.accessibilityLabel,
    )!;
    return [position, reps.props.value, weight.props.value, unit];
  });
}

function exerciseNames() {
  return screen
    .getAllByText(/^(Aperturas|Fondos|Press de banca)$/)
    .map((name) => name.props.children);
}

async function expectNoExercises(routineName: string) {
  await reopenRoutine(routineName);
  await screen.findByRole('button', { name: 'Agregar ejercicio' });
  await act(async () => jest.advanceTimersByTimeAsync(100));
  expect(screen.queryByText(/ series?$/)).not.toBeOnTheScreen();
}
