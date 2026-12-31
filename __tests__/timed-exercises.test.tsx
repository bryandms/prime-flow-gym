import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import { account, startSupabaseServer } from '../test-support/supabase-server';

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

async function signInOnAnotherDevice() {
  await screen.unmount();
  startWithEmptyDatabase();
  startSignedOut();
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await press('Entrar');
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

async function chooseType(type: TypeLabel) {
  await fireEvent.press(screen.getByRole('radio', { name: type }));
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
