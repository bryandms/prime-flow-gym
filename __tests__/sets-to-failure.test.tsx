import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { returnToVersionWithoutFailure } from '../test-support/previous-versions';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import {
  account,
  loseConnection,
  serverPlannedSets,
  serverWorkoutSets,
  startSupabaseServer,
} from '../test-support/supabase-server';

/** What the row of a set shows in place of its reps or time. */
const TO_FAILURE = 'Al fallo';

const INVALID_REPS = 'Escribe repeticiones entre 1 y 999.';
const INVALID_TIME = 'Escribe un tiempo entre 0:01 y 9:59:59.';

type TypeLabel = 'Repeticiones' | 'Tiempo';
/** The digits of the reps or the time, or the mark. */
type PlannedSet = [result: string, weight: string];

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('marks sets of reps or time as to failure', async () => {
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', [
    ['12', '20'],
    [TO_FAILURE, '30'],
    [TO_FAILURE, ''],
  ]);
  await addExercise('Plancha', 'Tiempo', [
    ['100', ''],
    [TO_FAILURE, '5'],
  ]);

  async function expectSavedSets() {
    await openExercise('Fondos, 3 series');
    expect(shownSets()).toEqual([
      ['12', '20'],
      [TO_FAILURE, '30'],
      [TO_FAILURE, ''],
    ]);
    await press('Volver');
    await openExercise('Plancha, 2 series');
    expect(shownSets()).toEqual([
      ['1:00', ''],
      [TO_FAILURE, '5'],
    ]);
  }

  await expectSavedSets();
  await reopenEditor();
  await expectSavedSets();
  await signInOnAnotherDevice();
  await openEditor();
  await expectSavedSets();
});

it('requires reps or time again when the mark is removed', async () => {
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', [[TO_FAILURE, '30']]);
  await addExercise('Plancha', 'Tiempo', [[TO_FAILURE, '']]);

  await openExercise('Fondos, 1 serie');
  await mark(1, false);
  expect(shownSets()).toEqual([['', '30']]);
  await press('Listo');
  expect(screen.getByText(INVALID_REPS)).toBeOnTheScreen();
  await fireEvent.changeText(resultInput(1), '8');
  await press('Listo');
  await openExercise('Fondos, 1 serie');
  expect(shownSets()).toEqual([['8', '30']]);
  await press('Volver');

  await openExercise('Plancha, 1 serie');
  await mark(1, false);
  await press('Listo');
  expect(screen.getByText(INVALID_TIME)).toBeOnTheScreen();
  await mark(1);
  expect(screen.queryByText(INVALID_TIME)).not.toBeOnTheScreen();
  await mark(1, false);
  await fireEvent.changeText(resultInput(1), '45');
  await mark(1);
  await mark(1, false);
  expect(shownSets()).toEqual([['0:45', '']]);
  await press('Listo');

  await signInOnAnotherDevice();
  await openEditor();
  await openExercise('Fondos, 1 serie');
  expect(shownSets()).toEqual([['8', '30']]);
  await press('Volver');
  await openExercise('Plancha, 1 serie');
  expect(shownSets()).toEqual([['0:45', '']]);
});

it('copies the mark to a new set and to every set', async () => {
  await openNewRoutine();
  await openNewExercise('Fondos', 'Repeticiones');
  await writeSets([[TO_FAILURE, '30']]);
  await press('Agregar serie');
  expect(shownSets()).toEqual([
    [TO_FAILURE, '30'],
    [TO_FAILURE, '30'],
  ]);

  await mark(2, false);
  await press('Agregar serie');
  await press('Listo');
  expect(screen.getAllByText(INVALID_REPS)).toHaveLength(2);
  await press('Igualar todas');
  expect(screen.queryByText(INVALID_REPS)).not.toBeOnTheScreen();
  const setsToFailure = [
    [TO_FAILURE, '30'],
    [TO_FAILURE, '30'],
    [TO_FAILURE, '30'],
  ];
  expect(shownSets()).toEqual(setsToFailure);
  await press('Listo');
  await openExercise('Fondos, 3 series');
  expect(shownSets()).toEqual(setsToFailure);

  await mark(1, false);
  await fireEvent.changeText(resultInput(1), '12');
  await press('Igualar todas');
  await press('Listo');
  await openExercise('Fondos, 3 series');
  expect(shownSets()).toEqual([
    ['12', '30'],
    ['12', '30'],
    ['12', '30'],
  ]);
});

it('restores a removed set to failure', async () => {
  const sets: PlannedSet[] = [
    ['12', '20'],
    [TO_FAILURE, '30'],
  ];
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', sets);
  await openExercise('Fondos, 2 series');
  await press('Quitar serie 2');
  expect(shownSets()).toEqual([['12', '20']]);
  await press('Deshacer');
  expect(shownSets()).toEqual(sets);

  await press('Quitar ejercicio');
  await press('Deshacer');
  await openExercise('Fondos, 2 series');
  expect(shownSets()).toEqual(sets);
});

it('keeps the mark on the screen when a download arrives', async () => {
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', [
    ['12', ''],
    ['10', ''],
    ['8', ''],
    [TO_FAILURE, ''],
  ]);
  await openExercise('Fondos, 4 series');
  await mark(1);
  await fireEvent.changeText(resultInput(2), '15');

  const updatedAt = new Date(Date.now() + 1_000).toISOString();
  const changes = [
    { reps: 11 },
    { reps: null, is_to_failure: true },
    { reps: null, is_to_failure: true },
    { reps: 6, is_to_failure: false },
  ];
  serverPlannedSets.forEach((plannedSet, index) =>
    Object.assign(plannedSet, { ...changes[index], weight: 5, updated_at: updatedAt }),
  );
  await returnToApp();

  const mergedSets = [
    [TO_FAILURE, '5'],
    ['15', '5'],
    [TO_FAILURE, '5'],
    ['6', '5'],
  ];
  expect(shownSets()).toEqual(mergedSets);
  await mark(1, false);
  expect(shownSets()[0]).toEqual(['11', '5']);
  await mark(1);
  await press('Listo');
  await openExercise('Fondos, 4 series');
  expect(shownSets()).toEqual(mergedSets);
});

it('does not offer the mark for cardio', async () => {
  await openNewRoutine();
  await openNewExercise('Caminadora', 'Cardio');
  expectNoMark();
  await fireEvent.changeText(screen.getByLabelText('Duración (min:s)'), '2000');
  await press('Listo');
  await openExercise('Caminadora, 1 serie');
  expectNoMark();
});

it('logs the reps or time reached, also after reopening the app', async () => {
  await openNewRoutine();
  await openNewExercise('Fondos', 'Repeticiones');
  await writeSets([
    ['12', '20'],
    [TO_FAILURE, '30'],
    [TO_FAILURE, ''],
  ]);
  await press('Más descanso');
  await press('Listo');
  await addExercise('Plancha', 'Tiempo', [[TO_FAILURE, '5']]);
  const recoverConnection = await goOffline();
  await startWorkout();

  await openExercise('Fondos');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 20 kg, Ahora',
    'Serie 2, Al fallo × 30 kg, Pendiente',
    'Serie 3, Al fallo, Pendiente',
  ]);
  await press('Completar serie 1');
  await press('Saltar descanso');
  expect(repsInput()).toHaveDisplayValue('');
  expect(loggedWeightInput()).toHaveDisplayValue('30');
  await fireEvent.changeText(repsInput(), '9');
  await press('Completar serie 2');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  await press('Saltar descanso');

  await reopenWorkout();
  await openExercise('Fondos');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 20 kg, Hecha',
    'Serie 2, 9 reps × 30 kg, Hecha',
    'Serie 3, Al fallo, Ahora',
  ]);
  await fireEvent.changeText(repsInput(), '15');
  await press('Completar serie 3');
  expect(screen.getByText('1 de 2 ejercicios completados')).toBeOnTheScreen();
  await press('Volver');

  await openExercise('Plancha');
  expect(setLabels()).toEqual(['Serie 1, Al fallo × 5 kg, Ahora']);
  expect(timeInput()).toHaveDisplayValue('');
  expect(screen.getByRole('button', { name: 'Iniciar serie 1' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Completar serie/ })).not.toBeOnTheScreen();
  await fireEvent.changeText(timeInput(), '52');
  await press('Registrar sin cronómetro');
  expect(setLabels()).toEqual(['Serie 1, 0:52 × 5 kg, Hecha']);
  await press('Volver');
  await press('Finalizar entrenamiento');
  await screen.findByRole('header', { name: 'Rutina A terminada' });
  expect(screen.getByLabelText('2 ejercicios completados')).toBeOnTheScreen();
  expect(screen.getByLabelText('4 series realizadas')).toBeOnTheScreen();

  await recoverConnection();
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(4));
  const planToFailure = {
    planned_reps: null,
    planned_duration_seconds: null,
    is_to_failure: true,
  };
  expect(serverWorkoutSets).toEqual([
    expect.objectContaining({ planned_reps: 12, is_to_failure: false, reps: 12, weight: 20 }),
    expect.objectContaining({ ...planToFailure, planned_weight: 30, reps: 9, weight: 30 }),
    expect.objectContaining({ ...planToFailure, planned_weight: null, reps: 15, weight: null }),
    expect.objectContaining({ ...planToFailure, reps: null, duration_seconds: 52, weight: 5 }),
  ]);
});

it('does not complete a set to failure without a result', async () => {
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', [[TO_FAILURE, '30']]);
  await addExercise('Plancha', 'Tiempo', [[TO_FAILURE, '']]);
  await startWorkout();

  await openExercise('Fondos');
  await press('Completar serie 1');
  expect(screen.getByText(INVALID_REPS)).toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, Al fallo × 30 kg, Ahora']);
  await press('Volver');

  await openExercise('Plancha');
  await press('Registrar sin cronómetro');
  expect(screen.getByText(INVALID_TIME)).toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, Al fallo, Ahora']);
});

it('adds an extra set to failure after another one', async () => {
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', [[TO_FAILURE, '30']]);
  await startWorkout();
  await openExercise('Fondos');
  await press('Agregar serie');
  expect(setLabels()).toEqual([
    'Serie 1, Al fallo × 30 kg, Pendiente',
    'Serie 2, Al fallo × 30 kg, Ahora',
  ]);
  expect(repsInput()).toHaveDisplayValue('');
  await fireEvent.changeText(repsInput(), '9');
  await fireEvent.changeText(loggedWeightInput(), '32,5');
  await press('Completar serie 2');

  await press('Agregar serie');
  const labels = [
    'Serie 1, Al fallo × 30 kg, Pendiente',
    'Serie 2, 9 reps × 32,5 kg, Hecha',
    'Serie 3, Al fallo × 32,5 kg, Ahora',
  ];
  expect(setLabels()).toEqual(labels);
  expect(repsInput()).toHaveDisplayValue('');
  expect(loggedWeightInput()).toHaveDisplayValue('32,5');
  await press('Completar serie 3');
  expect(screen.getByText(INVALID_REPS)).toBeOnTheScreen();

  await fireEvent.changeText(repsInput(), '7');
  await press('Completar serie 3');
  await press('Volver');
  await finishWithPendingSets();
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(3));
  expect(serverWorkoutSets).toContainEqual(
    expect.objectContaining({ is_to_failure: true, planned_reps: null, planned_weight: 32.5 }),
  );
});

it('does not change a workout already started', async () => {
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', [
    ['12', '20'],
    [TO_FAILURE, '30'],
  ]);
  await startWorkout();
  await press('Volver');
  await openEditor();
  await openExercise('Fondos, 2 series');
  await mark(1);
  await mark(2, false);
  await fireEvent.changeText(resultInput(2), '8');
  await press('Listo');

  await reopenWorkout();
  await openExercise('Fondos');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 20 kg, Ahora',
    'Serie 2, Al fallo × 30 kg, Pendiente',
  ]);
});

it('shows sets to failure in the history and as last results', async () => {
  await finishWorkoutToFailure();

  const results = [
    ['Fondos', '12 × 20 kg, fallo: 9 × 30 kg, fallo: 15 reps, 1 serie sin hacer'],
    ['Plancha', 'fallo: 0:52 × 5 kg'],
  ];
  await openPastWorkout();
  expect(exerciseResults()).toEqual(results);
  await signInOnAnotherDevice();
  await openPastWorkout();
  expect(exerciseResults()).toEqual(results);

  await press('Volver');
  await press('Entrenar');
  await press('Iniciar Rutina A');
  await openExercise('Fondos');
  expect(screen.getByText('Última vez: 12 reps × 20 kg')).toBeOnTheScreen();
  await press('Completar serie 1');
  expect(screen.getByText('Última vez: 9 reps × 30 kg, al fallo')).toBeOnTheScreen();
  expect(repsInput()).toHaveDisplayValue('');
  await fireEvent.changeText(repsInput(), '10');
  await press('Completar serie 2');
  expect(screen.getByText('Última vez: 15 reps, al fallo')).toBeOnTheScreen();
  await press('Volver');
  await openExercise('Plancha');
  expect(screen.getByText('Última vez: 0:52 × 5 kg, al fallo')).toBeOnTheScreen();
  await press('Volver');
  await finishWithPendingSets();

  await openEditor();
  await openExercise('Plancha, 1 serie');
  await mark(1, false);
  await fireEvent.changeText(resultInput(1), '100');
  await press('Listo');
  await startWorkout();
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  expect(screen.getByText('0:52 × 5 kg, al fallo')).toBeOnTheScreen();
});

it('corrects the result of a set to failure, or marks it as not done', async () => {
  await finishWorkoutToFailure();
  await openPastWorkout();

  await openCorrection('Fondos');
  expect(screen.queryByRole('switch')).not.toBeOnTheScreen();
  expect(screen.queryByText(TO_FAILURE)).not.toBeOnTheScreen();
  expect(resultInput(2)).toHaveDisplayValue('9');
  await fireEvent.changeText(resultInput(2), '');
  await press('Listo');
  expect(screen.getByText(INVALID_REPS)).toBeOnTheScreen();
  await fireEvent.changeText(resultInput(2), '11');
  await fireEvent.changeText(resultInput(3), '');
  await fireEvent.changeText(resultInput(4), '6');
  await press('Listo');

  await openCorrection('Plancha');
  await fireEvent.changeText(resultInput(1), '');
  await fireEvent.changeText(weightInput(1), '');
  await press('Listo');

  const results = [
    ['Fondos', '12 × 20 kg, fallo: 11 × 30 kg, fallo: 6 reps, 1 serie sin hacer'],
    ['Plancha', 'Sin hacer'],
  ];
  expect(exerciseResults()).toEqual(results);
  await signInOnAnotherDevice();
  await openPastWorkout();
  expect(exerciseResults()).toEqual(results);
  await openCorrection('Plancha');
  await fireEvent.changeText(resultInput(1), '48');
  await press('Listo');
  expect(exerciseResults()[1]).toEqual(['Plancha', 'fallo: 0:48']);
});

it('keeps routines, workouts and pending changes when updating from the previous version', async () => {
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', [
    ['12', '5'],
    ['10', ''],
  ]);
  await addExercise('Plancha', 'Tiempo', [['100', '']]);
  const recoverConnection = await goOffline();
  await startWorkout();
  await openExercise('Fondos');
  await fireEvent.changeText(repsInput(), '11');
  await press('Completar serie 1');
  await press('Volver');
  await finishWithPendingSets();
  await press('Iniciar Rutina A');
  await openExercise('Fondos');
  await press('Completar serie 1');
  await screen.unmount();
  returnToVersionWithoutFailure();

  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');
  await openExercise('Fondos');
  expect(setLabels()).toEqual(['Serie 1, 12 reps × 5 kg, Hecha', 'Serie 2, 10 reps, Ahora']);
  await press('Completar serie 2');
  await press('Volver');
  await press('Volver');
  await openEditor();
  await openExercise('Plancha, 1 serie');
  expect(shownSets()).toEqual([['1:00', '']]);
  await press('Volver');
  await openExercise('Fondos, 2 series');
  expect(shownSets()).toEqual([
    ['12', '5'],
    ['10', ''],
  ]);
  await mark(2);
  await press('Listo');
  await press('Volver');
  await openPastWorkout();
  expect(exerciseResults()).toEqual([
    ['Fondos', '11 × 5 kg, 1 serie sin hacer'],
    ['Plancha', 'Sin hacer'],
  ]);

  await recoverConnection();
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(3));
  expect(serverWorkoutSets[0]).toMatchObject({ planned_reps: 12, is_to_failure: false, reps: 11 });
  expect(serverPlannedSets.map(({ reps, is_to_failure }) => [reps, is_to_failure])).toEqual([
    [12, false],
    [null, true],
    [null, false],
  ]);
});

it('keeps the size of the column labels only next to the switch', async () => {
  await finishWorkoutToFailure();
  await openPastWorkout();
  await openCorrection('Fondos');
  for (const label of ['Repeticiones', 'Peso (opcional)']) {
    expect(screen.getByText(label)).not.toHaveProp('maxFontSizeMultiplier', 1);
  }
  await press('Volver');
  await press('Volver');

  await press('Entrenar');
  await openEditor();
  await openExercise('Fondos, 4 series');
  // The sets to failure repeat the label of their column, which is the first one.
  const labels = [
    screen.getByText('Repeticiones'),
    screen.getByText('Peso (opcional)'),
    screen.getAllByText(TO_FAILURE)[0],
  ];
  for (const label of labels) expect(label).toHaveProp('maxFontSizeMultiplier', 1);
});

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

/** One finished workout with a set of each kind, and a last one that was not done. */
async function finishWorkoutToFailure() {
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', [
    ['12', '20'],
    [TO_FAILURE, '30'],
    [TO_FAILURE, ''],
    [TO_FAILURE, ''],
  ]);
  await addExercise('Plancha', 'Tiempo', [[TO_FAILURE, '5']]);
  await startWorkout();
  await openExercise('Fondos');
  await press('Completar serie 1');
  await fireEvent.changeText(repsInput(), '9');
  await press('Completar serie 2');
  await fireEvent.changeText(repsInput(), '15');
  await press('Completar serie 3');
  await press('Volver');
  await openExercise('Plancha');
  await fireEvent.changeText(timeInput(), '52');
  await press('Registrar sin cronómetro');
  await press('Volver');
  await finishWithPendingSets();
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

async function addExercise(name: string, type: TypeLabel, sets: PlannedSet[]) {
  await openNewExercise(name, type);
  await writeSets(sets);
  await press('Listo');
}

/** Leaves its sets open. */
async function openNewExercise(name: string, type: string) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('radio', { name: type }));
  await press('Continuar');
  await screen.findByRole('header', { name });
}

/** The screen opens with its first set. */
async function writeSets(sets: PlannedSet[]) {
  for (const [index, [result, weight]] of sets.entries()) {
    const position = index + 1;
    if (index > 0) await press('Agregar serie');
    await mark(position, result === TO_FAILURE);
    if (result !== TO_FAILURE) await fireEvent.changeText(resultInput(position), result);
    await fireEvent.changeText(weightInput(position), weight);
  }
}

async function mark(position: number, isToFailure = true) {
  await fireEvent(failureSwitch(position), 'valueChange', isToFailure);
}

/** The reps or the time of each set, or its mark, and its weight. */
function shownSets() {
  return screen.getAllByLabelText(/^Peso en (kg|lb), serie \d+$/).map((weight, index) => {
    const position = index + 1;
    const isToFailure = failureSwitch(position).props.value;
    const input = screen.queryByLabelText(resultLabel(position));
    return [isToFailure && !input ? TO_FAILURE : input?.props.value, weight.props.value];
  });
}

function expectNoMark() {
  expect(screen.getByLabelText('Duración (min:s)')).toBeOnTheScreen();
  expect(screen.queryByRole('switch')).not.toBeOnTheScreen();
  expect(screen.queryByText(TO_FAILURE)).not.toBeOnTheScreen();
}

function failureSwitch(position: number) {
  return screen.getByRole('switch', { name: `Al fallo, serie ${position}` });
}

function resultInput(position: number) {
  return screen.getByLabelText(resultLabel(position));
}

function resultLabel(position: number) {
  return new RegExp(`^(Repeticiones|Tiempo), serie ${position}$`);
}

function weightInput(position: number) {
  return screen.getByLabelText(new RegExp(`^Peso en (kg|lb), serie ${position}$`));
}

/** The position, values and status of each set of the open workout, from top to bottom. */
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

function repsInput() {
  return screen.getByLabelText('Repeticiones, toca para escribir');
}

function timeInput() {
  return screen.getByLabelText('Tiempo, toca para escribir');
}

function loggedWeightInput() {
  return screen.getByLabelText('Peso en kg, toca para escribir');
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
