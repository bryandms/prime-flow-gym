import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { disconnectNetwork, startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startWithNotifications } from '../test-support/notifications';
import { startSignedIn } from '../test-support/secure-store';
import { loseConnection, startSupabaseServer } from '../test-support/supabase-server';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
  startWithNotifications();
});

it('skips an exercise with a reason and notes, also after reopening the app', async () => {
  await openWorkout([
    { name: 'Press de banca', setCount: 2 },
    { name: 'Fondos', setCount: 1 },
  ]);
  loseConnection();
  await act(async () => disconnectNetwork());
  await openExercise('Press de banca');
  await press('Omitir');
  expect(screen.getByRole('header', { name: 'Omitir Press de banca' })).toBeOnTheScreen();
  expect(screen.getByText('Quedará en el entrenamiento con su motivo.')).toBeOnTheScreen();
  expect(reasonOptions()).toEqual([
    ['Máquina fuera de servicio', false],
    ['Equipo ocupado', false],
    ['Ejercicio no realizado', false],
    ['Otro motivo', false],
  ]);
  await chooseReason('Máquina fuera de servicio');
  await fireEvent.changeText(notesInput(), '  Vuelve el lunes ');
  await press('Omitir ejercicio');

  async function expectSkippedExercise() {
    expect(exerciseLabels()).toEqual([
      'Press de banca, 2 series, Omitido',
      'Fondos, 1 serie, Pendiente',
    ]);
    expect(screen.getByLabelText('Progreso: 1 de 2 ejercicios resueltos')).toBeOnTheScreen();
    await press('Finalizar entrenamiento');
    expect(
      screen.getByText('Hay 1 ejercicio sin empezar. Se guardará lo que ya hiciste.'),
    ).toBeOnTheScreen();
    await press('Seguir entrenando');

    await openExercise('Press de banca');
    expect(screen.getByText('Omitido: máquina fuera de servicio')).toBeOnTheScreen();
    expect(screen.getByText('Vuelve el lunes')).toBeOnTheScreen();
    expect(screen.getByText('0 de 2 ejercicios completados')).toBeOnTheScreen();
    expect(setLabels()).toEqual([
      'Serie 1, 12 reps × 20 kg, Sin hacer',
      'Serie 2, 12 reps × 20 kg, Sin hacer',
    ]);
    for (const missing of ['Omitir', 'Completar serie 1', 'Agregar serie']) {
      expect(screen.queryByRole('button', { name: missing })).not.toBeOnTheScreen();
    }
    await press('Volver');
  }

  await expectSkippedExercise();
  await reopenWorkout();
  await expectSkippedExercise();
});

it('does not skip without a reason', async () => {
  await openWorkout([{ name: 'Press de banca', setCount: 1 }]);
  await openExercise('Press de banca');
  await press('Omitir');
  await fireEvent.changeText(notesInput(), 'Vuelve el lunes');
  await press('Omitir ejercicio');
  expect(screen.getByText('Elige un motivo.')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Omitir Press de banca' })).toBeOnTheScreen();

  await chooseReason('Equipo ocupado');
  expect(screen.queryByText('Elige un motivo.')).not.toBeOnTheScreen();
  await press('Cancelar');
  await press('Volver');
  expect(exerciseLabels()).toEqual(['Press de banca, 1 serie, Pendiente']);
});

type ExerciseValues = { name: string; setCount: number; rest?: '1:30' };

/** Creates the routine, starts it and leaves the list of exercises open. Each set is 12 × 20 kg. */
async function openWorkout(exercises: ExerciseValues[]) {
  await renderRouter('./app', { initialUrl: '/' });
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await press('Guardar rutina');
  await press('Editar Rutina A');
  await screen.findByDisplayValue('Rutina A');
  for (const exercise of exercises) await addExercise(exercise);
  await press('Volver');
  await startWorkout();
}

async function addExercise({ name, setCount, rest }: ExerciseValues) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await press('Continuar');
  await screen.findByRole('header', { name });
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '12');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '20');
  for (let count = 1; count < setCount; count++) await press('Agregar serie');
  if (rest) await press('Más descanso');
  await press('Listo');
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

async function chooseReason(name: string) {
  await fireEvent.press(screen.getByRole('radio', { name }));
}

function notesInput() {
  return screen.getByLabelText('Observaciones (opcional)');
}

/** Each reason, and whether it is chosen. */
function reasonOptions() {
  return within(screen.getByLabelText('Motivo'))
    .getAllByRole('radio')
    .map(({ props }) => [props.accessibilityLabel, props.accessibilityState.checked]);
}

/** The name, sets and status of each exercise in the list, from top to bottom. */
function exerciseLabels() {
  return screen
    .getAllByRole('button', { name: /, (Pendiente|En curso|Hecho|Omitido)$/ })
    .map((exercise) => exercise.props.accessibilityLabel);
}

/** The position, values and status of each set of the open exercise, from top to bottom. */
function setLabels() {
  return screen.getAllByLabelText(/^Serie \d+, /).map((set) => set.props.accessibilityLabel);
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await wait(1);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}
