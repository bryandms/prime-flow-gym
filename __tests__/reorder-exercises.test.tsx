import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { dragRow } from '../test-support/drag';
import { startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import { startSupabaseServer } from '../test-support/supabase-server';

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
