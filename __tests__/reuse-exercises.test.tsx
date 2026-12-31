import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import { startSupabaseServer } from '../test-support/supabase-server';

type SetValues = { reps: string; weight?: string };
type TypeLabel = 'Repeticiones' | 'Tiempo' | 'Cardio';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('adds a saved exercise to another routine with its own sets and rest', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12', weight: '20' }]);
  await press('Volver');
  await createRoutine('Rutina B');

  await reuseExercise('Press de banca', [
    { reps: '8', weight: '40' },
    { reps: '6', weight: '45' },
  ]);

  expect(await screen.findByRole('button', { name: 'Press de banca, 2 series' })).toBeOnTheScreen();
  await reopenApp();
  await openEditor('Rutina B');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['8', '40'],
    ['6', '45'],
  ]);
  expect(shownRest()).toBe('1:30');
});

async function openApp() {
  await renderRouter('./app', { initialUrl: '/' });
}

async function reopenApp() {
  await screen.unmount();
  await openApp();
}

/** From the list of routines, and leaves its editor open. */
async function createRoutine(name: string) {
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await press('Guardar rutina');
  await openEditor(name);
}

async function openEditor(name: string) {
  await press(`Editar ${name}`);
  await screen.findByDisplayValue(name);
}

/** From the editor of the routine, and returns to it. Without rest. */
async function createExercise(name: string, sets: SetValues[]) {
  await openNewExercise(name, 'Repeticiones');
  await writeSets(sets);
  await saveSets();
}

/** Leaves its sets open. */
async function openNewExercise(name: string, type: TypeLabel) {
  await openList();
  await press('Crear ejercicio nuevo');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('radio', { name: type }));
  await press('Continuar');
  await screen.findByRole('header', { name });
}

/** From the editor of the routine, and returns to it. With a rest of 1:30. */
async function reuseExercise(name: string, sets: SetValues[]) {
  await openList();
  await chooseExercise(name);
  await writeSets(sets);
  await press('Más descanso');
  await saveSets();
}

async function openList() {
  await press('Agregar ejercicio');
  await screen.findByRole('header', { name: 'Agregar ejercicio' });
}

/** From the list of saved exercises. Leaves its sets open. */
async function chooseExercise(name: string) {
  await press(new RegExp(`^${name}, `));
  await screen.findByRole('header', { name });
}

/** The screen opens with its first set. */
async function writeSets(sets: SetValues[]) {
  for (const [index, { reps, weight = '' }] of sets.entries()) {
    const position = index + 1;
    if (index > 0) await press('Agregar serie');
    await fireEvent.changeText(screen.getByLabelText(`Repeticiones, serie ${position}`), reps);
    await fireEvent.changeText(screen.getByLabelText(`Peso en kg, serie ${position}`), weight);
  }
}

async function saveSets() {
  await press('Listo');
  await screen.findByRole('header', { name: 'Editar rutina' });
}

/** From the editor of the routine. */
async function openExercise(name: string) {
  await press(new RegExp(`^${name}, `));
  await screen.findByRole('header', { name });
}

/** The reps and weight in the fields of each set. */
function savedSets() {
  return screen
    .getAllByLabelText(/^Repeticiones, serie \d+$/)
    .map((reps, index) => [
      reps.props.value,
      screen.getByLabelText(`Peso en kg, serie ${index + 1}`).props.value,
    ]);
}

/** The rest time of the open exercise of the routine. */
function shownRest() {
  return screen.getByText(/^(\d+:\d{2}|Sin descanso)$/).props.children;
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string | RegExp) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}
