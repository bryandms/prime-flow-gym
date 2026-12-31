import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import { startSupabaseServer } from '../test-support/supabase-server';

type SetValues = { reps: string; weight?: string };
type ExerciseValues = { name: string; sets: SetValues[] };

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

it('lists finished workouts from newest to oldest', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  jest.setSystemTime(new Date(2026, 10, 30, 9, 0, 0));
  await startWorkout('Rutina A');
  await completeExercise(benchPress);
  await completeExercise(flyes);
  jest.setSystemTime(new Date(2026, 10, 30, 10, 5, 0));
  await press('Finalizar entrenamiento');
  await press('Listo');
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await startWorkout('Rutina A');
  await completeExercise(benchPress);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 48, 20));
  await finishWithPendingExercises();
  await press('Listo');

  await openHistory();

  expect(await workoutLabels()).toEqual([
    'Rutina A, lunes 28 de diciembre, 48 min, 2 series, 1 ejercicio sin completar',
    'Rutina A, lunes 30 de noviembre, 1 h 5 min, 3 series',
  ]);
  expect(monthsFromTopToBottom()).toEqual(['Diciembre 2026', 'Noviembre 2026']);
  const newestWorkout = within(screen.getByRole('button', { name: /28 de diciembre/ }));
  expect(newestWorkout.getByText('28')).toBeOnTheScreen();
  expect(newestWorkout.getByText('lun')).toBeOnTheScreen();
  expect(newestWorkout.getByText('Rutina A')).toBeOnTheScreen();
  expect(newestWorkout.getByText('48 min')).toBeOnTheScreen();
  expect(newestWorkout.getByText('2 series, 1 ejercicio sin completar')).toBeOnTheScreen();
  expect(newestWorkout.getByLabelText('Progreso: 1 de 2 ejercicios resueltos')).toBeOnTheScreen();
});

async function openAppWithRoutine(name: string, exercises: ExerciseValues[]) {
  await renderRouter('./app', { initialUrl: '/' });
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await press('Guardar rutina');
  await press(`Editar ${name}`);
  await screen.findByDisplayValue(name);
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
  for (const [index, { reps, weight = '' }] of sets.entries()) {
    if (index > 0) await press('Agregar serie');
    const position = index + 1;
    await fireEvent.changeText(screen.getByLabelText(`Repeticiones, serie ${position}`), reps);
    await fireEvent.changeText(screen.getByLabelText(`Peso en kg, serie ${position}`), weight);
  }
  await press('Listo');
  await screen.findByRole('header', { name: 'Editar rutina' });
}

async function startWorkout(routineName: string) {
  await press(`Iniciar ${routineName}`);
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** Completes every set with its planned values. */
async function completeExercise({ name, sets }: ExerciseValues) {
  await openExercise(name);
  for (const index of sets.keys()) await completeSet(index + 1);
  await press('Elegir otro ejercicio');
  await screen.findByRole('button', { name: new RegExp(`^${name}, .*Hecho$`) });
}

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

async function completeSet(position: number) {
  await press(`Completar serie ${position}`);
  // Right after saving, the main button ignores presses.
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

async function finishWithPendingExercises() {
  await press('Finalizar entrenamiento');
  // The panel repeats the label of the button that opened it, and is the last one on the screen.
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finalizar entrenamiento' }).at(-1)!);
  await screen.findByRole('header', { name: / terminada$/ });
}

async function openHistory() {
  await press('Historial');
  await screen.findByRole('header', { name: 'Historial' });
}

/** What each workout of the history says, from top to bottom. */
async function workoutLabels() {
  const workouts = await screen.findAllByRole('button', { name: /^Rutina/ });
  return fromTopToBottom(workouts).map((workout) => workout.props.accessibilityLabel);
}

function monthsFromTopToBottom() {
  return fromTopToBottom(screen.getAllByRole('header', { name: / \d{4}$/ })).map(
    (month) => month.props.children,
  );
}

type ScreenElement = ReturnType<typeof screen.getByText>;

// FlashList reuses rows, so their order in the tree is not the order on the screen.
function fromTopToBottom(elements: ScreenElement[]) {
  return elements
    .map((element) => ({ element, top: distanceFromTop(element) }))
    .sort((first, second) => first.top - second.top)
    .map(({ element }) => element);
}

function distanceFromTop(rowContent: ScreenElement) {
  let element: ScreenElement | null = rowContent;
  while (element) {
    const { position, top } = StyleSheet.flatten(element.props.style) ?? {};
    if (position === 'absolute' && top !== undefined) return Number(top);
    element = element.parent;
  }
  throw new Error('The element is not inside a list row.');
}

async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}
