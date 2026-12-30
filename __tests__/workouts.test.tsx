import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { disconnectNetwork, startWithNetwork } from '../test-support/network';
import { pauseQueries, runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import { loseConnection, startSupabaseServer } from '../test-support/supabase-server';

type SetValues = { reps: string; weight?: string };
type ExerciseValues = { name: string; weightUnit?: 'kg' | 'lb'; sets: SetValues[] };

const benchPress: ExerciseValues = {
  name: 'Press de banca',
  sets: [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
  ],
};
const flyes: ExerciseValues = { name: 'Aperturas', sets: [{ reps: '15' }] };

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('starts a workout with the exercises and sets of the routine', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);

  await startWorkout('Rutina A');

  expect(await screen.findByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(exerciseLabels()).toEqual([
    'Press de banca, 2 series, Pendiente',
    'Aperturas, 1 serie, Pendiente',
  ]);
});

it('starts a workout offline', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  loseConnection();
  await act(async () => disconnectNetwork());

  await startWorkout('Rutina A');

  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('keeps the workout in progress after reopening the app', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  await startWorkout('Rutina A');

  await reopenWorkout();

  expect(screen.getByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(exerciseLabels()).toEqual([
    'Press de banca, 2 series, Pendiente',
    'Aperturas, 1 serie, Pendiente',
  ]);
});

it('does not offer to start another workout while one is in progress', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await createRoutine('Rutina B', [flyes]);
  expect(await screen.findByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Iniciar Rutina B' })).toBeOnTheScreen();

  await startWorkout('Rutina A');
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

  expect(
    await screen.findByText('Finaliza este entrenamiento para iniciar otro.'),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Iniciar/ })).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Continuar entrenamiento' })).toBeOnTheScreen();
});

it('starts only one workout when the button is pressed twice', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  const startButton = await screen.findByRole('button', { name: 'Iniciar Rutina A' });

  const resumeQueries = pauseQueries();
  await fireEvent.press(startButton);
  await fireEvent.press(startButton);
  await act(async () => resumeQueries());
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(await screen.findAllByRole('button', { name: 'Continuar entrenamiento' })).toHaveLength(1);
});

it('does not offer to start a routine without sets', async () => {
  await openAppWithRoutine('Rutina A', []);

  expect(await screen.findByText('Agrega ejercicios para entrenar.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Iniciar Rutina A' })).not.toBeOnTheScreen();

  await openEditor('Rutina A');
  await addExercise(benchPress);
  await addExercise(flyes);
  await screen.unmount();
  // Another device can remove every set of an exercise.
  runOnDatabase(`
    UPDATE planned_sets SET deleted_at = '2026-01-01T00:00:00.000Z' WHERE reps = 15
  `);
  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByText('1 ejercicio, 2 series')).toBeOnTheScreen();
  await startWorkout('Rutina A');

  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('keeps the workout unchanged when its routine changes or is deleted', async () => {
  const labels = ['Press de banca, 2 series, Pendiente', 'Aperturas, 1 serie, Pendiente'];
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  await startWorkout('Rutina A');
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

  await openEditor('Rutina A');
  await openExerciseEditor(benchPress);
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await openExerciseEditor(flyes);
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar ejercicio' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Rutina B');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  expect(await screen.findByText('Rutina B')).toBeOnTheScreen();

  await continueWorkout();
  expect(screen.getByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(exerciseLabels()).toEqual(labels);
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

  await openEditor('Rutina B');
  await fireEvent.press(screen.getByRole('button', { name: 'Eliminar rutina' }));
  await screen.findByRole('header', { name: '¿Eliminar Rutina B?' });
  await fireEvent.press(screen.getAllByRole('button', { name: 'Eliminar rutina' }).at(-1)!);
  await waitFor(() => expect(screen.queryByText('Rutina B')).not.toBeOnTheScreen());

  await continueWorkout();
  expect(screen.getByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(exerciseLabels()).toEqual(labels);
});

it('shows an error when the workout cannot be started', async () => {
  const startError = 'No se pudo iniciar el entrenamiento. Inténtalo de nuevo.';
  await openAppWithRoutine('Rutina A', [benchPress]);
  runOnDatabase(`
    CREATE TRIGGER reject_sets BEFORE INSERT ON workout_sets
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await fireEvent.press(await screen.findByRole('button', { name: 'Iniciar Rutina A' }));

  expect(await screen.findByText(startError)).toBeOnTheScreen();
  await reopenApp();
  expect(await screen.findByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Continuar entrenamiento' })).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Iniciar Rutina A' }));
  expect(await screen.findByText(startError)).toBeOnTheScreen();
  runOnDatabase('DROP TRIGGER reject_sets');
  await startWorkout('Rutina A');
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(screen.queryByText(startError)).not.toBeOnTheScreen();
});

async function openAppWithRoutine(name: string, exercises: ExerciseValues[]) {
  await renderRouter('./app', { initialUrl: '/' });
  await createRoutine(name, exercises);
}

async function createRoutine(name: string, exercises: ExerciseValues[]) {
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  await openEditor(name);
  for (const exercise of exercises) await addExercise(exercise);
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Tus rutinas' });
}

async function openEditor(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: `Editar ${name}` }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await screen.findByDisplayValue(name);
}

async function addExercise({ name, weightUnit = 'kg', sets }: ExerciseValues) {
  await fireEvent.press(await screen.findByRole('button', { name: 'Agregar ejercicio' }));
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
  await screen.findByRole('header', { name });
  await fireEvent.press(screen.getByRole('radio', { name: weightUnit }));
  for (const [index, { reps, weight = '' }] of sets.entries()) {
    if (index > 0) await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
    const position = index + 1;
    await fireEvent.changeText(screen.getByLabelText(`Repeticiones, serie ${position}`), reps);
    await fireEvent.changeText(
      screen.getByLabelText(`Peso en ${weightUnit}, serie ${position}`),
      weight,
    );
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
}

async function startWorkout(routineName: string) {
  await fireEvent.press(await screen.findByRole('button', { name: `Iniciar ${routineName}` }));
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** The name, sets and status of each exercise, from top to bottom. */
function exerciseLabels() {
  return screen
    .getAllByRole('button', { name: /, (Pendiente|En curso|Hecho)$/ })
    .map((exercise) => exercise.props.accessibilityLabel);
}

async function reopenApp() {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
}

async function reopenWorkout() {
  await reopenApp();
  await continueWorkout();
}

async function continueWorkout() {
  await fireEvent.press(await screen.findByRole('button', { name: 'Continuar entrenamiento' }));
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

async function openExerciseEditor({ name }: ExerciseValues) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('button', { name: 'Quitar ejercicio' });
}
