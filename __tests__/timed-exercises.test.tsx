import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { readFromDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import { account, serverPlannedSets, startSupabaseServer } from '../test-support/supabase-server';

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
  expect(plannedSets()).toEqual(savedSets);

  await reopenEditor();
  await openExercise('Plancha, 2 series');
  expect(plannedSets()).toEqual(savedSets);

  await signInOnAnotherDevice();
  await openEditor();
  await openExercise('Plancha, 2 series');
  expect(plannedSets()).toEqual(savedSets);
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
  expect(plannedSets()).toEqual([
    ['1:00', '10'],
    ['0:50', ''],
  ]);

  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '115');
  await press('Igualar todas');
  await press('Listo');

  await signInOnAnotherDevice();
  await openEditor();
  await openExercise('Plancha, 2 series');
  expect(plannedSets()).toEqual([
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
  expect(plannedSets()).toEqual([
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
  expect(plannedSets()).toEqual(mergedSets);
  await press('Listo');
  await openExercise('Plancha, 2 series');
  expect(plannedSets()).toEqual(mergedSets);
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

/** Leaves its sets open. */
async function openNewExercise(name: string, type: TypeLabel) {
  await press('Agregar ejercicio');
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
function plannedSets() {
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
