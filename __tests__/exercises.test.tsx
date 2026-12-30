import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { disconnectNetwork, startWithNetwork } from '../test-support/network';
import { pauseQueries, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import { loseConnection, startSupabaseServer } from '../test-support/supabase-server';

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
  const names = screen.getAllByText(/^(Aperturas|Fondos|Press de banca)$/);
  expect(names.map((name) => name.props.children)).toEqual([
    'Press de banca',
    'Aperturas',
    'Fondos',
  ]);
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

/** Turns on airplane mode. */
async function goOffline() {
  loseConnection();
  await act(async () => disconnectNetwork());
}

async function openNewRoutine(name: string) {
  await renderRouter('./app', { initialUrl: '/' });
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

async function openEditor(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: `Editar ${name}` }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await screen.findByDisplayValue(name);
}

async function addExercise(name: string, sets: SetValues[]) {
  await openSets(name);
  await fillSets(sets);
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
}

async function openSets(exerciseName: string) {
  await fireEvent.press(await screen.findByRole('button', { name: 'Agregar ejercicio' }));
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
