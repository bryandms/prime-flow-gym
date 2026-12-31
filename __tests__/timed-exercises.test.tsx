import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { fontSizes } from '@/shared/ui';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import {
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { returnToVersionWithoutTypes } from '../test-support/previous-versions';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import {
  account,
  loseConnection,
  serverExercises,
  serverPlannedSets,
  serverWorkoutExercises,
  serverWorkoutSets,
  startSupabaseServer,
} from '../test-support/supabase-server';

const INVALID_TIME = 'Escribe un tiempo entre 0:01 y 9:59:59.';

type SetValues = { time: string; weight?: string };

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('adds a timed exercise with individual sets', async () => {
  await openNewRoutine();
  await openNewExercise('Plancha', 'Tiempo');
  expect(screen.getByText('Tiempo (min:s)')).toBeOnTheScreen();
  await writePlannedSets([{ time: '100', weight: '10' }, { time: '45' }]);
  await press('Listo');

  const savedSets = [
    ['1:00', '10'],
    ['0:45', ''],
  ];
  await openExercise('Plancha, 2 series');
  expect(shownSets()).toEqual(savedSets);

  await reopenEditor();
  await openExercise('Plancha, 2 series');
  expect(shownSets()).toEqual(savedSets);

  await signInOnAnotherDevice();
  await openEditor();
  await openExercise('Plancha, 2 series');
  expect(shownSets()).toEqual(savedSets);
});

it('adds a cardio exercise with a single set and no weight', async () => {
  await openNewRoutine();
  await openNewExercise('Caminadora', 'Cardio');
  expect(screen.getByText('El cardio se hace en una sola serie.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Agregar serie' })).not.toBeOnTheScreen();
  expect(screen.queryByText(/^Peso/)).not.toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Duración (min:s)'), '2000');
  await press('Listo');

  await openExercise('Caminadora, 1 serie');
  expectOnlyDuration('20:00');

  await reopenEditor();
  await openExercise('Caminadora, 1 serie');
  expectOnlyDuration('20:00');

  await signInOnAnotherDevice();
  await openEditor();
  await openExercise('Caminadora, 1 serie');
  expectOnlyDuration('20:00');
});

it('shows only the fields of the chosen type', async () => {
  await openNewRoutine();
  await openNewExercise('Remo', 'Tiempo');
  expect(fieldLabels()).toEqual(['Tiempo, serie 1', 'Peso en kg, serie 1']);
  await writePlannedSets([{ time: '100', weight: '10' }, { time: '45' }]);
  await press('Más descanso');

  await changeType('Cardio');
  expect(fieldLabels()).toEqual(['Duración (min:s)']);
  expect(screen.getByLabelText('Duración (min:s)')).toHaveDisplayValue('');
  expect(screen.getByText('1:30')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Duración (min:s)'), '2000');

  await changeType('Repeticiones');
  expect(fieldLabels()).toEqual(['Repeticiones, serie 1', 'Peso en kg, serie 1']);
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '12');
  await press('Listo');

  await openExercise('Remo, 1 serie');
  expect(fieldLabels()).toEqual(['Repeticiones, serie 1', 'Peso en kg, serie 1']);
  expect(screen.queryByRole('radio', { name: 'Tiempo' })).not.toBeOnTheScreen();
});

it('writes the time from its digits', async () => {
  await openNewRoutine();
  await openNewExercise('Plancha', 'Tiempo');
  await expectTimeWrittenFromDigits('Tiempo, serie 1');

  await changeType('Cardio');
  await expectTimeWrittenFromDigits('Duración (min:s)');
  await press('Listo');
  await openExercise('Plancha, 1 serie');
  expectOnlyDuration('1:30');
});

it('does not save an invalid time', async () => {
  await openNewRoutine();
  await openNewExercise('Plancha', 'Tiempo');
  await expectInvalidTimesRejected('Tiempo, serie 1');

  await changeType('Cardio');
  await expectInvalidTimesRejected('Duración (min:s)');

  await fireEvent.changeText(screen.getByLabelText('Duración (min:s)'), '95959');
  expect(screen.queryByText(INVALID_TIME)).not.toBeOnTheScreen();
  await press('Listo');
  await openExercise('Plancha, 1 serie');
  expectOnlyDuration('9:59:59');
});

it('changes the time of a saved exercise', async () => {
  await openNewRoutine();
  await addExercise('Plancha', [{ time: '100', weight: '10' }, { time: '45' }]);

  await openExercise('Plancha, 2 series');
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 2'), '50');
  await press('Listo');
  await openExercise('Plancha, 2 series');
  expect(shownSets()).toEqual([
    ['1:00', '10'],
    ['0:50', ''],
  ]);

  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '115');
  await press('Igualar todas');
  await press('Listo');

  await signInOnAnotherDevice();
  await openEditor();
  await openExercise('Plancha, 2 series');
  expect(shownSets()).toEqual([
    ['1:15', '10'],
    ['1:15', '10'],
  ]);
});

it('restores a removed timed exercise', async () => {
  await openNewRoutine();
  await addExercise('Plancha', [{ time: '100', weight: '10' }, { time: '45' }]);

  await openExercise('Plancha, 2 series');
  await press('Quitar ejercicio');
  expect(screen.queryByRole('button', { name: /^Plancha/ })).not.toBeOnTheScreen();
  await press('Deshacer');

  await openExercise('Plancha, 2 series');
  expect(shownSets()).toEqual([
    ['1:00', '10'],
    ['0:45', ''],
  ]);
});

it('keeps the time on the screen when a download arrives', async () => {
  await openNewRoutine();
  await addExercise('Plancha', [{ time: '100', weight: '10' }, { time: '45' }]);
  await openExercise('Plancha, 2 series');
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '115');

  const updatedAt = new Date(Date.now() + 1_000).toISOString();
  for (const plannedSet of serverPlannedSets) {
    Object.assign(plannedSet, { duration_seconds: 130, weight: 5, updated_at: updatedAt });
  }
  await returnToApp();

  const mergedSets = [
    ['1:15', '5'],
    ['2:10', '5'],
  ];
  expect(shownSets()).toEqual(mergedSets);
  await press('Listo');
  await openExercise('Plancha, 2 series');
  expect(shownSets()).toEqual(mergedSets);
});

it('logs the time and weight done, also after reopening the app', async () => {
  await openWorkout();
  const recoverConnection = await goOffline();
  await openExercise('Plancha');
  expect(setLabels()).toEqual(['Serie 1, 1:00 × 10 kg, Ahora', 'Serie 2, 0:45, Pendiente']);
  await fireEvent.changeText(timeInput(), '52');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, toca para escribir'), '12,5');
  await press('Registrar sin cronómetro');

  const loggedSets = ['Serie 1, 0:52 × 12,5 kg, Hecha', 'Serie 2, 0:45, Ahora'];
  expect(setLabels()).toEqual(loggedSets);
  await reopenWorkout();
  await openExercise('Plancha');
  expect(setLabels()).toEqual(loggedSets);
  await press('Registrar sin cronómetro');
  expect(screen.getByText('1 de 2 ejercicios completados')).toBeOnTheScreen();

  await press('Volver');
  await openExercise('Caminadora');
  expect(timeInput()).toHaveDisplayValue('20:00');
  expect(screen.queryByLabelText(/^Peso/)).not.toBeOnTheScreen();
  await fireEvent.changeText(timeInput(), '');
  await press('Registrar sin cronómetro');
  expect(screen.getByText(INVALID_TIME)).toBeOnTheScreen();
  await fireEvent.changeText(timeInput(), '1890');
  await press('Registrar sin cronómetro');
  expect(setLabels()).toEqual(['Serie 1, 19:30, Hecha']);

  await press('Volver');
  await press('Finalizar entrenamiento');
  await screen.findByRole('header', { name: 'Rutina A terminada' });
  expect(screen.getByLabelText('2 ejercicios completados')).toBeOnTheScreen();
  expect(screen.getByLabelText('3 series realizadas')).toBeOnTheScreen();

  await recoverConnection();
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(3));
  expect(serverWorkoutExercises.map(({ name, type }) => [name, type])).toEqual([
    ['Plancha', 'time'],
    ['Caminadora', 'cardio'],
  ]);
  expect(serverWorkoutSets).toEqual([
    expect.objectContaining({
      planned_reps: null,
      planned_duration_seconds: 60,
      planned_weight: 10,
      reps: null,
      duration_seconds: 52,
      weight: 12.5,
    }),
    expect.objectContaining({ planned_duration_seconds: 45, duration_seconds: 45, weight: null }),
    expect.objectContaining({
      planned_duration_seconds: 1_200,
      duration_seconds: 1_170,
      weight: null,
    }),
  ]);
});

it('changes the time in steps', async () => {
  await openWorkout();
  await openExercise('Plancha');
  await press('Más tiempo');
  expect(timeInput()).toHaveDisplayValue('1:05');
  await press('Menos tiempo');
  await press('Menos tiempo');
  expect(timeInput()).toHaveDisplayValue('0:55');
  await fireEvent.changeText(timeInput(), '3');
  await press('Menos tiempo');
  expect(timeInput()).toHaveDisplayValue('0:01');
  await fireEvent.changeText(timeInput(), '');
  await press('Más tiempo');
  expect(timeInput()).toHaveDisplayValue('0:05');
  await press('Registrar sin cronómetro');
  expect(setLabels()[0]).toBe('Serie 1, 0:05 × 10 kg, Hecha');

  await press('Volver');
  await openExercise('Caminadora');
  await press('Más tiempo');
  expect(timeInput()).toHaveDisplayValue('21:00');
  await press('Menos tiempo');
  await press('Menos tiempo');
  expect(timeInput()).toHaveDisplayValue('19:00');
  await fireEvent.changeText(timeInput(), '95930');
  await press('Más tiempo');
  expect(timeInput()).toHaveDisplayValue('9:59:59');
});

it('adds an extra timed set, but not to cardio', async () => {
  await openWorkout();
  await openExercise('Plancha');
  await press('Registrar sin cronómetro');
  await fireEvent.changeText(timeInput(), '50');
  await press('Registrar sin cronómetro');
  await press('Agregar serie');
  expect(setLabels()).toEqual([
    'Serie 1, 1:00 × 10 kg, Hecha',
    'Serie 2, 0:50, Hecha',
    'Serie 3, 0:50, Ahora',
  ]);
  expect(timeInput()).toHaveDisplayValue('0:50');
  await press('Agregar serie');
  expect(setLabels()[3]).toBe('Serie 4, 0:50, Ahora');

  await press('Volver');
  await openExercise('Caminadora');
  expect(setLabels()).toEqual(['Serie 1, 20:00, Ahora']);
  expect(screen.queryByRole('button', { name: 'Agregar serie' })).not.toBeOnTheScreen();
});

it('starts the rest after a timed set', async () => {
  await openNewRoutine();
  await openNewExercise('Plancha', 'Tiempo');
  await writePlannedSets([{ time: '100' }, { time: '45' }]);
  await press('Más descanso');
  await press('Listo');
  await openNewExercise('Caminadora', 'Cardio');
  await fireEvent.changeText(screen.getByLabelText('Duración (min:s)'), '2000');
  await press('Más descanso');
  await press('Más descanso');
  await press('Listo');
  await startWorkout();

  await openExercise('Plancha');
  await press('Registrar sin cronómetro');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('1:29')).toBeOnTheScreen();

  await press('Volver');
  await openExercise('Caminadora');
  await press('Registrar sin cronómetro');
  expect(screen.getByText('1:44')).toBeOnTheScreen();
});

it('does not change the type or time of a workout already started', async () => {
  await openWorkout();
  await press('Volver');
  await openEditor();
  await openExercise('Plancha, 2 series');
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '200');
  await press('Listo');
  // No screen can change the type, so this checks that the workout has its own.
  runOnDatabase(`UPDATE exercises SET type = 'reps'`);

  await reopenWorkout();
  await openExercise('Plancha');
  expect(setLabels()).toEqual(['Serie 1, 1:00 × 10 kg, Ahora', 'Serie 2, 0:45, Pendiente']);
  expect(timeInput()).toHaveDisplayValue('1:00');
});

it('shows the times in the history and as last results', async () => {
  await openWorkout();
  await openExercise('Plancha');
  await fireEvent.changeText(timeInput(), '52');
  await press('Registrar sin cronómetro');
  await press('Volver');
  await openExercise('Caminadora');
  await fireEvent.changeText(timeInput(), '1930');
  await press('Registrar sin cronómetro');
  await press('Volver');
  await finishWithPendingSets();

  await openPastWorkout();
  const results = [
    ['Plancha', '0:52 × 10 kg, 1 serie sin hacer'],
    ['Caminadora', '19:30'],
  ];
  expect(exerciseResults()).toEqual(results);

  await signInOnAnotherDevice();
  await openPastWorkout();
  expect(exerciseResults()).toEqual(results);
  await press('Volver');
  await press('Entrenar');
  await press('Iniciar Rutina A');
  await openExercise('Plancha');
  expect(screen.getByText('Última vez: 0:52 × 10 kg')).toBeOnTheScreen();
  await press('Registrar sin cronómetro');
  expect(screen.queryByText(/^Última vez/)).not.toBeOnTheScreen();
  await press('Volver');
  await openExercise('Caminadora');
  expect(screen.getByText('Última vez: 19:30')).toBeOnTheScreen();
});

it('corrects the time of a past set, or marks it as not done', async () => {
  await openWorkout();
  await openExercise('Plancha');
  await press('Registrar sin cronómetro');
  await press('Registrar sin cronómetro');
  await press('Volver');
  await openExercise('Caminadora');
  await press('Registrar sin cronómetro');
  await press('Volver');
  await press('Finalizar entrenamiento');
  await press('Listo');
  await openPastWorkout();

  await openCorrection('Plancha');
  expect(shownSets()).toEqual([
    ['1:00', '10'],
    ['0:45', ''],
  ]);
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '');
  await press('Listo');
  expect(screen.getByText(INVALID_TIME)).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '70');
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 2'), '');
  await press('Listo');
  expect(exerciseResults()[0]).toEqual(['Plancha', '1:10 × 10 kg, 1 serie sin hacer']);

  await openCorrection('Caminadora');
  expectOnlyDuration('20:00');
  await fireEvent.changeText(screen.getByLabelText('Duración (min:s)'), '');
  await press('Listo');
  expect(exerciseResults()[1]).toEqual(['Caminadora', 'Sin hacer']);
  await openCorrection('Caminadora');
  await fireEvent.changeText(screen.getByLabelText('Duración (min:s)'), '1845');
  await press('Listo');
  const results = [
    ['Plancha', '1:10 × 10 kg, 1 serie sin hacer'],
    ['Caminadora', '18:45'],
  ];
  expect(exerciseResults()).toEqual(results);
  await signInOnAnotherDevice();
  await openPastWorkout();
  expect(exerciseResults()).toEqual(results);
});

it('keeps routines, workouts and pending changes when updating from the previous version', async () => {
  await openNewRoutine();
  await openNewExercise('Fondos', 'Repeticiones');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '12');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '5');
  await press('Agregar serie');
  await press('Listo');
  const recoverConnection = await goOffline();
  await startWorkout();
  await openExercise('Fondos');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, toca para escribir'), '11');
  await press('Completar serie 1');
  await press('Volver');
  await finishWithPendingSets();
  await press('Iniciar Rutina A');
  await openExercise('Fondos');
  await press('Completar serie 1');
  await screen.unmount();
  returnToVersionWithoutTypes();

  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');
  await openExercise('Fondos');
  expect(setLabels()).toEqual(['Serie 1, 12 reps × 5 kg, Hecha', 'Serie 2, 12 reps × 5 kg, Ahora']);
  await press('Completar serie 2');
  await press('Volver');
  await press('Volver');
  await openEditor();
  await openExercise('Fondos, 2 series');
  expect(fieldLabels()[0]).toBe('Repeticiones, serie 1');
  expect(screen.getByLabelText('Repeticiones, serie 2')).toHaveDisplayValue('12');
  await press('Volver');
  await addExercise('Plancha', [{ time: '100' }]);
  await openExercise('Plancha, 1 serie');
  expect(shownSets()).toEqual([['1:00', '']]);
  await press('Volver');
  await press('Volver');
  await openPastWorkout();
  expect(exerciseResults()).toEqual([['Fondos', '11 × 5 kg, 1 serie sin hacer']]);

  await recoverConnection();
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(2));
  expect(serverWorkoutSets[0]).toMatchObject({ planned_reps: 12, reps: 11, weight: 5 });
  expect(serverExercises.map(({ name, type }) => [name, type])).toEqual([
    ['Fondos', 'reps'],
    ['Plancha', 'time'],
  ]);
});

it('uploads a timed set marked as not done without results', async () => {
  await openWorkout();
  await openExercise('Plancha');
  await press('Registrar sin cronómetro');
  await chooseSet(1);
  await press('Marcar como no hecha');
  expect(setLabels()[0]).toBe('Serie 1, 1:00 × 10 kg, Ahora');
  await press('Volver');
  await finishWithPendingSets();

  await waitFor(() => expect(serverWorkoutSets).toHaveLength(3));
  expect(serverWorkoutSets).toContainEqual(
    expect.objectContaining({
      planned_duration_seconds: 60,
      duration_seconds: null,
      weight: null,
      completed_at: null,
    }),
  );
});

it('tidies the time of a workout when leaving its field', async () => {
  await openWorkout();
  await openExercise('Plancha');
  await fireEvent.changeText(timeInput(), '90');
  await fireEvent(timeInput(), 'blur');
  expect(timeInput()).toHaveDisplayValue('1:30');
});

it('shows a newer time in an open correction, but keeps the written one', async () => {
  await openWorkout();
  await openExercise('Plancha');
  await press('Registrar sin cronómetro');
  await press('Registrar sin cronómetro');
  await press('Volver');
  await finishWithPendingSets();
  await openPastWorkout();
  await openCorrection('Plancha');
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '115');

  const correctedAt = new Date(Date.now() + 1_000).toISOString();
  for (const doneSet of serverWorkoutSets.filter(({ completed_at }) => completed_at !== null)) {
    Object.assign(doneSet, {
      duration_seconds: 130,
      corrected_at: correctedAt,
      updated_at: correctedAt,
    });
  }
  await returnToApp();

  expect(shownSets()).toEqual([
    ['1:15', '10'],
    ['2:10', ''],
  ]);
});

it('tidies the time copied to a new set', async () => {
  await openNewRoutine();
  await openNewExercise('Plancha', 'Tiempo');
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '90');
  await press('Agregar serie');
  expect(screen.getByLabelText('Tiempo, serie 2')).toHaveDisplayValue('1:30');
});

it('tidies the time copied to every set', async () => {
  await openNewRoutine();
  await openNewExercise('Plancha', 'Tiempo');
  await press('Agregar serie');
  await press('Agregar serie');
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '90');
  await press('Igualar todas');
  expect(screen.getByLabelText('Tiempo, serie 2')).toHaveDisplayValue('1:30');
  expect(screen.getByLabelText('Tiempo, serie 3')).toHaveDisplayValue('1:30');
});

it('shows a long time smaller only when it shares the row with the weight', async () => {
  await openWorkout();
  await openExercise('Plancha');
  const regularSize = { fontSize: fontSizes.heading };
  const smallSize = { fontSize: fontSizes.body };
  await fireEvent.changeText(timeInput(), '959');
  expect(timeInput()).toHaveStyle(regularSize);
  await fireEvent.changeText(timeInput(), '1000');
  expect(timeInput()).toHaveStyle(smallSize);
  await fireEvent.changeText(timeInput(), '95959');
  expect(timeInput()).toHaveStyle(smallSize);
  const weightInput = screen.getByLabelText('Peso en kg, toca para escribir');
  await fireEvent.changeText(weightInput, '102,5');
  expect(weightInput).toHaveStyle(regularSize);

  await press('Volver');
  await openExercise('Caminadora');
  expect(timeInput()).toHaveDisplayValue('20:00');
  expect(timeInput()).toHaveStyle(regularSize);
});

it('keeps the unit selector compact, and fills the row with the types', async () => {
  const growing = { flexGrow: 1 };
  await openNewRoutine();
  await openNewExercise('Plancha', 'Tiempo');
  for (const unit of ['kg', 'lb']) {
    expect(screen.getByRole('radio', { name: unit })).not.toHaveStyle(growing);
  }

  await changeType('Repeticiones');
  for (const unit of ['kg', 'lb']) {
    expect(screen.getByRole('radio', { name: unit })).not.toHaveStyle(growing);
  }

  await press('Volver');
  for (const type of ['Repeticiones', 'Tiempo', 'Cardio']) {
    expect(screen.getByRole('radio', { name: type })).toHaveStyle(growing);
  }
});

type TypeLabel = 'Repeticiones' | 'Tiempo' | 'Cardio';

/** Leaves the editor of the routine open. */
async function openNewRoutine() {
  await renderRouter('./app', { initialUrl: '/' });
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await press('Guardar rutina');
  await openEditor();
}

async function openEditor() {
  await press('Editar Rutina A');
  await screen.findByDisplayValue('Rutina A');
}

async function reopenEditor() {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor();
}

/** A workout in progress with a timed exercise and a cardio one. */
async function openWorkout() {
  await openNewRoutine();
  await addExercise('Plancha', [{ time: '100', weight: '10' }, { time: '45' }]);
  await addCardio('Caminadora', '2000');
  await startWorkout();
}

/** From the editor of the routine. */
async function startWorkout() {
  await press('Volver');
  await press('Iniciar Rutina A');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

async function reopenWorkout() {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** From the list of exercises, and returns to the routines. */
async function finishWithPendingSets() {
  await press('Finalizar entrenamiento');
  // The panel that asks repeats the label of the button that opened it.
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finalizar entrenamiento' }).at(-1)!);
  await screen.findByRole('header', { name: 'Rutina A terminada' });
  await press('Listo');
}

async function openPastWorkout() {
  await press('Historial');
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, / }));
  await screen.findByRole('header', { name: 'Rutina A' });
}

async function openCorrection(name: string) {
  await press(`Corregir ${name}`);
  await screen.findByRole('header', { name });
}

/** Returns how to recover the connection. */
async function goOffline() {
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());

  return async () => {
    recoverRequests();
    await act(async () => reconnectNetwork());
  };
}

async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

async function signInOnAnotherDevice() {
  await screen.unmount();
  startWithEmptyDatabase();
  startSignedOut();
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await press('Entrar');
}

async function addExercise(name: string, sets: SetValues[]) {
  await openNewExercise(name, 'Tiempo');
  await writePlannedSets(sets);
  await press('Listo');
}

async function addCardio(name: string, time: string) {
  await openNewExercise(name, 'Cardio');
  await fireEvent.changeText(screen.getByLabelText('Duración (min:s)'), time);
  await press('Listo');
}

/** Leaves its sets open. */
async function openNewExercise(name: string, type: TypeLabel) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await chooseType(type);
  await press('Continuar');
  await screen.findByRole('header', { name });
}

/** From the sets of a new exercise, which it opens again. */
async function changeType(type: TypeLabel) {
  await press('Volver');
  await chooseType(type);
  await press('Continuar');
}

async function chooseType(type: TypeLabel) {
  await fireEvent.press(screen.getByRole('radio', { name: type }));
}

function fieldLabels() {
  return screen
    .getAllByLabelText(/, serie \d+$|^Duración/)
    .filter(({ props }) => props.onChangeText)
    .map(({ props }) => props.accessibilityLabel);
}

/** The screen opens with its first set. */
async function writePlannedSets(sets: SetValues[]) {
  for (const [index, { time, weight = '' }] of sets.entries()) {
    const position = index + 1;
    if (index > 0) await press('Agregar serie');
    await fireEvent.changeText(screen.getByLabelText(`Tiempo, serie ${position}`), time);
    await fireEvent.changeText(screen.getByLabelText(`Peso en kg, serie ${position}`), weight);
  }
}

/** The time and weight in the fields of each set. */
function shownSets() {
  return screen
    .getAllByLabelText(/^Tiempo, serie \d+$/)
    .map((time, index) => [
      time.props.value,
      screen.getByLabelText(`Peso en kg, serie ${index + 1}`).props.value,
    ]);
}

async function expectInvalidTimesRejected(label: string) {
  for (const time of ['', '000', '100000', '99999']) {
    await fireEvent.changeText(screen.getByLabelText(label), '1');
    await fireEvent.changeText(screen.getByLabelText(label), time);
    await press('Listo');
    expect(screen.getByText(INVALID_TIME)).toBeOnTheScreen();
    expect(readFromDatabase('SELECT id FROM exercises')).toEqual([]);
  }
}

async function expectTimeWrittenFromDigits(label: string) {
  const field = screen.getByLabelText(label);
  await typeKeys(field, '130');
  expect(field).toHaveDisplayValue('1:30');
  await fireEvent.changeText(field, '1:3');
  expect(field).toHaveDisplayValue('0:13');
  await fireEvent.changeText(field, '');
  await typeKeys(field, '10509');
  await fireEvent(field, 'blur');
  expect(field).toHaveDisplayValue('1:05:09');

  await fireEvent.changeText(field, '');
  await typeKeys(field, '90');
  await fireEvent(field, 'blur');
  expect(field).toHaveDisplayValue('1:30');
}

/** Each key adds to what the field shows, as the keyboard does. */
async function typeKeys(field: ReturnType<typeof screen.getByLabelText>, keys: string) {
  for (const key of keys) await fireEvent.changeText(field, `${field.props.value}${key}`);
}

function expectOnlyDuration(duration: string) {
  expect(screen.getByLabelText('Duración (min:s)')).toHaveDisplayValue(duration);
  expect(screen.queryByLabelText(/, serie \d+$/)).not.toBeOnTheScreen();
}

async function chooseSet(position: number) {
  await press(setLabels()[position - 1]);
}

/** In the open set of a workout. */
function timeInput() {
  return screen.getByLabelText('Tiempo, toca para escribir');
}

/** The position, values and status of each set, from top to bottom. */
function setLabels() {
  return screen.getAllByLabelText(/^Serie \d+, /).map((set) => set.props.accessibilityLabel);
}

/** The name of each exercise of the open workout with what was done, from top to bottom. */
function exerciseResults() {
  return screen.getAllByTestId('exercise-result').map((exercise) =>
    within(exercise)
      .getAllByText(/./)
      .map((text) => text.props.children),
  );
}

/** The label can include what the row says after the name. */
async function openExercise(label: string) {
  const [name] = label.split(', ');
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${label}`) }));
  await screen.findByRole('header', { name });
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}
