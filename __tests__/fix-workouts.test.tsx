import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { readFromDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import { startSupabaseServer } from '../test-support/supabase-server';

type SetValues = { reps: string; weight: string };
type ExerciseValues = { name: string; sets: SetValues[] };

const benchPress: ExerciseValues = {
  name: 'Press de banca',
  sets: [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
  ],
};
const flyes: ExerciseValues = { name: 'Aperturas', sets: [{ reps: '15', weight: '' }] };

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('corrects a completed set, also after reopening the app', async () => {
  await openAppWithRoutine([benchPress, flyes]);
  await startWorkout();
  await openExercise('Press de banca');
  await writeSet({ reps: '9' });
  await press('Completar serie 1');
  await press('Completar serie 2');
  const completionDates = readCompletionDates();

  await chooseSet(1);
  expect(setLabels()[0]).toBe('Serie 1, 9 reps × 20 kg, Hecha');
  expect(shownValues()).toEqual({ reps: '9', weight: '20' });
  await writeSet({ reps: '11', weight: '22,5' });
  await press('Guardar corrección');

  const labels = ['Serie 1, 11 reps × 22,5 kg, Hecha', 'Serie 2, 10 reps × 25 kg, Hecha'];
  await waitFor(() => expect(setLabels()).toEqual(labels));
  expect(screen.getByRole('button', { name: 'Elegir otro ejercicio' })).toBeOnTheScreen();
  expect(screen.getByText('1 de 2 ejercicios completados')).toBeOnTheScreen();
  // No screen shows when a set was done.
  expect(readCompletionDates()).toEqual(completionDates);

  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(labels);
  await chooseSet(1);
  expect(shownValues()).toEqual({ reps: '11', weight: '22,5' });
  // What is not saved is not kept, because the fields show what was logged.
  await writeSet({ reps: '99' });
  await chooseSet(2);
  await chooseSet(1);
  expect(shownValues()).toEqual({ reps: '11', weight: '22,5' });
});

it('marks a completed set as not done', async () => {
  await openAppWithRoutine([benchPress, flyes]);
  await startWorkout();
  await openExercise('Press de banca');
  expect(screen.queryByRole('button', { name: 'Marcar como no hecha' })).not.toBeOnTheScreen();
  await writeSet({ reps: '11', weight: '22,5' });
  await press('Completar serie 1');
  await press('Completar serie 2');
  expect(screen.getByText('1 de 2 ejercicios completados')).toBeOnTheScreen();

  await chooseSet(1);
  await press('Marcar como no hecha');

  const pendingLabels = ['Serie 1, 12 reps × 20 kg, Ahora', 'Serie 2, 10 reps × 25 kg, Hecha'];
  await waitFor(() => expect(setLabels()).toEqual(pendingLabels));
  expect(shownValues()).toEqual({ reps: '11', weight: '22,5' });
  expect(screen.queryByRole('button', { name: 'Marcar como no hecha' })).not.toBeOnTheScreen();
  expect(screen.getByText('0 de 2 ejercicios completados')).toBeOnTheScreen();

  await reopenWorkout();
  expect(
    screen.getByRole('button', { name: 'Press de banca, 1 de 2 series, En curso' }),
  ).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(pendingLabels);
  await press('Completar serie 1');
  await waitFor(() => expect(setLabels()[0]).toBe('Serie 1, 12 reps × 20 kg, Hecha'));
});

async function openAppWithRoutine(exercises: ExerciseValues[]) {
  await renderRouter('./app', { initialUrl: '/' });
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await press('Guardar rutina');
  await press('Editar Rutina A');
  await screen.findByDisplayValue('Rutina A');
  for (const exercise of exercises) await addExercise(exercise);
  await press('Volver');
  await screen.findByRole('header', { name: 'Tus rutinas' });
}

async function addExercise({ name, sets }: ExerciseValues) {
  await press('Agregar ejercicio');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await press('Continuar');
  await screen.findByRole('header', { name });
  for (const [index, { reps, weight }] of sets.entries()) {
    const position = index + 1;
    if (index > 0) await press('Agregar serie');
    await fireEvent.changeText(screen.getByLabelText(`Repeticiones, serie ${position}`), reps);
    await fireEvent.changeText(screen.getByLabelText(`Peso en kg, serie ${position}`), weight);
  }
  await press('Listo');
  await screen.findByRole('header', { name: 'Editar rutina' });
}

async function startWorkout() {
  await press('Iniciar Rutina A');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

async function reopenWorkout() {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

async function chooseSet(position: number) {
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^Serie ${position}, `) }));
}

/** Writes in the fields of the open set. */
async function writeSet({ reps, weight }: Partial<SetValues>) {
  if (reps !== undefined) await fireEvent.changeText(repsInput(), reps);
  if (weight !== undefined) await fireEvent.changeText(weightInput(), weight);
}

function repsInput() {
  return screen.getByLabelText('Repeticiones, toca para escribir');
}

function weightInput() {
  return screen.getByLabelText('Peso en kg, toca para escribir');
}

/** What the fields of the open set show. */
function shownValues() {
  return { reps: repsInput().props.value, weight: weightInput().props.value };
}

/** The position, values and status of each set, from top to bottom. */
function setLabels() {
  return screen.getAllByLabelText(/^Serie \d+, /).map((set) => set.props.accessibilityLabel);
}

function readCompletionDates() {
  return readFromDatabase('SELECT completed_at FROM workout_sets ORDER BY id');
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}
