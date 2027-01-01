import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { dragRow, holdRow } from '../test-support/drag';
import { startWithNetwork } from '../test-support/network';
import { readFromDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import { listUploads, startSupabaseServer } from '../test-support/supabase-server';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('moves an exercise up and down, also after reopening the app', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos', 'Remo']);

  await dragRow('Mover Press de banca', 2);
  await wait(1);
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca', 'Remo']);
  await reopenRoutine();
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca', 'Remo']);

  await dragRow('Mover Remo', -3);
  await wait(1);
  expect(exerciseNames()).toEqual(['Remo', 'Aperturas', 'Fondos', 'Press de banca']);
  await reopenRoutine();
  expect(exerciseNames()).toEqual(['Remo', 'Aperturas', 'Fondos', 'Press de banca']);
});

it('moves an exercise with the actions of TalkBack', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);
  expect(listActions('Press de banca')).toEqual(['Bajar']);
  expect(listActions('Aperturas')).toEqual(['Subir', 'Bajar']);
  expect(listActions('Fondos')).toEqual(['Subir']);

  await chooseAction('Press de banca', 'Bajar');
  expect(exerciseNames()).toEqual(['Aperturas', 'Press de banca', 'Fondos']);
  await chooseAction('Fondos', 'Subir');
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca']);

  await reopenRoutine();
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca']);
});

it('saves nothing when an exercise is dropped in its own place', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);
  const savedRows = readFromDatabase('SELECT * FROM routine_exercises ORDER BY id');
  const uploadCount = listUploads().length;

  const { moveBy, drop } = await holdRow('Mover Aperturas');
  await moveBy(1);
  await moveBy(-1);
  await drop();
  await wait(1);

  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos']);
  expect(readFromDatabase('SELECT * FROM routine_exercises ORDER BY id')).toEqual(savedRows);
  expect(listUploads()).toHaveLength(uploadCount);
});

it('shows no handle for a single exercise', async () => {
  await openApp();
  await createRoutine(['Press de banca']);
  expect(exerciseNames()).toEqual(['Press de banca']);
  expect(screen.queryByLabelText(/^Mover /)).not.toBeOnTheScreen();

  await createExercise('Aperturas');
  expect(screen.getAllByLabelText(/^Mover /)).toHaveLength(2);
});

async function openApp() {
  await renderRouter('./app', { initialUrl: '/' });
}

async function reopenRoutine() {
  await screen.unmount();
  await openApp();
  await openEditor();
}

/** From the list of routines. Leaves its editor open. Each exercise has one set of 12 reps. */
async function createRoutine(names: string[]) {
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await press('Guardar rutina');
  await openEditor();
  for (const name of names) await createExercise(name);
}

async function openEditor() {
  await press('Editar Rutina A');
  await screen.findByDisplayValue('Rutina A');
}

async function createExercise(name: string) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await press('Continuar');
  await screen.findByRole('header', { name });
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '12');
  await press('Listo');
  await screen.findByRole('header', { name: 'Editar rutina' });
}

/** What TalkBack offers on the handle of that exercise. */
function listActions(exerciseName: string) {
  return findActions(exerciseName).map(({ label }) => label);
}

async function chooseAction(exerciseName: string, label: string) {
  const action = findActions(exerciseName).find((candidate) => candidate.label === label)!;
  await fireEvent(screen.getByLabelText(`Mover ${exerciseName}`), 'accessibilityAction', {
    nativeEvent: { actionName: action.name },
  });
  await wait(1);
}

function findActions(exerciseName: string): { name: string; label: string }[] {
  return screen.getByLabelText(`Mover ${exerciseName}`).props.accessibilityActions ?? [];
}

/** From top to bottom. */
function exerciseNames() {
  return screen
    .getAllByRole('button', { name: /, \d+ series?$/ })
    .map(({ props }) => props.accessibilityLabel.replace(/, \d+ series?$/, ''));
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await wait(1);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}
