import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import { account, serverPlannedSets, startSupabaseServer } from '../test-support/supabase-server';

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
