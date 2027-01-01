import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { StyleSheet, type ViewStyle } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { colors, fontSizes } from '@/shared/ui';

import { leaveApp, returnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, startWithNetwork } from '../test-support/network';
import { readFromDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import {
  countPlayedSounds,
  listScheduledAlerts,
  listShownNotifications,
  startWithNotifications,
} from '../test-support/notifications';
import { startSignedIn } from '../test-support/secure-store';
import {
  loseConnection,
  serverWorkoutSets,
  startSupabaseServer,
} from '../test-support/supabase-server';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
  startWithNotifications();
});

it('counts up in a set to failure and saves the time reached', async () => {
  await openOlderWorkout([{ name: 'Plancha', sets: [{ weight: '10' }, { time: '45' }] }]);
  await openExercise('Plancha');
  expect(timeInput()).toHaveDisplayValue('');
  expect(screen.getByRole('button', { name: 'Registrar sin cronómetro' })).toBeOnTheScreen();
  await tap('Iniciar serie 1');
  await wait(0.5);
  expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
  expect(screen.getByText('0:00')).toBeOnTheScreen();
  expect(screen.getByText('al fallo')).toBeOnTheScreen();
  expect(screen.queryByText(/^de \d/)).not.toBeOnTheScreen();

  await wait(75);
  expect(screen.getByText('1:15')).toBeOnTheScreen();
  await press('Terminar y guardar 1:15');
  expect(setLabels()).toEqual(['Serie 1, 1:15 × 10 kg, Hecha', 'Serie 2, 0:45, Ahora']);

  // The next one has a target, so it counts down.
  await press('Iniciar serie 2');
  expect(screen.getByText('0:44')).toBeOnTheScreen();
  expect(screen.getByText('de 0:45')).toBeOnTheScreen();
  expect(screen.queryByText('al fallo')).not.toBeOnTheScreen();
});

it('starts a set to failure without a time, but not with an invalid weight', async () => {
  const weightError = 'Escribe un peso entre 0,01 y 999,99, o déjalo vacío.';
  await openOlderWorkout([{ name: 'Plancha', sets: [{ weight: '10' }, {}] }]);
  await openExercise('Plancha');
  await fireEvent.changeText(weightInput(), '1000');
  await press('Iniciar serie 1');
  expect(screen.getByText(weightError)).toBeOnTheScreen();
  expect(screen.queryByText(/^Escribe un tiempo/)).not.toBeOnTheScreen();
  expect(setLabels()[0]).toBe('Serie 1, Al fallo × 10 kg, Ahora');

  await fireEvent.changeText(weightInput(), '12,5');
  await press('Iniciar serie 1');
  expect(screen.getByText('0:01')).toBeOnTheScreen();
  await press('Terminar y guardar 0:01');
  expect(setLabels()).toEqual(['Serie 1, 0:01 × 12,5 kg, Hecha', 'Serie 2, Al fallo, Ahora']);

  // A time in the field does not matter, and neither does the weight when it is empty.
  await fireEvent.changeText(timeInput(), '52');
  await press('Iniciar serie 2');
  expect(screen.getByText('0:01')).toBeOnTheScreen();
  await wait(60);
  await press('Terminar y guardar 1:01');
  expect(setLabels()[1]).toBe('Serie 2, 1:01, Hecha');
});

it('starts the rest after a set to failure, and lets its time be corrected', async () => {
  await openOlderWorkout([
    { name: 'Plancha', sets: [{ weight: '10' }, { time: '45' }], rest: '1:30' },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(30);
  await press('Terminar y guardar 0:31');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await press('Saltar descanso');

  await chooseSet(1);
  expect(timeInput()).toHaveDisplayValue('0:31');
  expect(weightInput()).toHaveDisplayValue('10');
  await fireEvent.changeText(timeInput(), '28');
  await press('Guardar corrección');
  expect(setLabels()).toEqual(['Serie 1, 0:28 × 10 kg, Hecha', 'Serie 2, 0:45, Ahora']);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();

  await chooseSet(1);
  await press('Marcar como no hecha');
  expect(setLabels()[0]).toBe('Serie 1, Al fallo × 10 kg, Ahora');
  await press('Iniciar serie 1');
  expect(screen.getByText('0:01')).toBeOnTheScreen();
});

it('pauses and resumes a set to failure without counting the pause', async () => {
  await openOlderWorkout([{ name: 'Plancha', sets: [{}, { time: '45' }] }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(20);
  expect(screen.getByText('0:21')).toBeOnTheScreen();
  await press('Pausar');
  expect(screen.getByText('En pausa')).toBeOnTheScreen();
  expect(screen.getByText('al fallo')).toBeOnTheScreen();
  await wait(300);
  expect(screen.getByText('0:21')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Terminar y guardar 0:21' })).toBeOnTheScreen();

  await press('Reanudar');
  expect(screen.queryByText('En pausa')).not.toBeOnTheScreen();
  expect(screen.getByText('0:22')).toBeOnTheScreen();
  await wait(10);
  await press('Terminar y guardar 0:32');
  expect(setLabels()).toEqual(['Serie 1, 0:32, Hecha', 'Serie 2, 0:45, Ahora']);
});

it('keeps counting up after reopening the app, in the list and in other exercises', async () => {
  await openOlderWorkout([
    { name: 'Plancha', sets: [{ weight: '10' }, { time: '45' }] },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  loseConnection();
  await act(async () => disconnectNetwork());
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await press('Volver');
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();
  expect(screen.getByText('0:02')).toBeOnTheScreen();
  await openExercise('Fondos');
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();
  expect(screen.getByText('0:02')).toBeOnTheScreen();

  // The timers of the app stop with the phone locked, but the clock does not.
  await act(async () => leaveApp());
  jest.setSystemTime(Date.now() + 120_000);
  await act(async () => returnToApp());
  await wait(1);
  expect(screen.getByText('2:03')).toBeOnTheScreen();

  await closeApp();
  await wait(10);
  await reopenWorkout();
  expect(screen.getByText('2:14')).toBeOnTheScreen();
  await press('Ver');
  expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
  expect(screen.getByText('al fallo')).toBeOnTheScreen();
  await press('Pausar');
  await closeApp();
  await wait(3_600);
  await reopenWorkout();
  expect(screen.getByText('En pausa')).toBeOnTheScreen();
  expect(screen.getByText('2:15')).toBeOnTheScreen();
  await press('Ver');
  await press('Terminar y guardar 2:15');
  expect(setLabels()[0]).toBe('Serie 1, 2:15 × 10 kg, Hecha');
});

it('does not sound while counting up, except for the rest of another exercise', async () => {
  await openOlderWorkout([
    { name: 'Plancha', sets: [{}, { time: '45' }], rest: '1:30' },
    { name: 'Remo', type: 'Repeticiones', sets: [{ time: '12' }], rest: '0:15' },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(600);
  expect(countPlayedSounds()).toBe(0);
  await press('Volver');

  await openExercise('Remo');
  await press('Completar serie 1');
  await wait(13);
  expect(countPlayedSounds()).toBe(0);
  await wait(1);
  expect(countPlayedSounds()).toBe(1);
  await closeApp();
  await wait(3_600);
  expect(countPlayedSounds()).toBe(1);
  expect(listShownNotifications()).toEqual([]);

  // Finishing the set takes the sound of its end away, and leaves only the one of its rest.
  await reopenWorkout();
  await press('Ver');
  await press(savingLabel());
  expectSounds([{ title: 'Descanso terminado', body: 'Plancha', secondsLeft: 89 }]);
});

it('saves the time reached when finishing the workout', async () => {
  await openWorkout([{ name: 'Plancha', sets: [{ weight: '10' }, { time: '45' }], rest: '1:30' }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(20);
  await press('Finalizar');
  await confirm('Finalizar entrenamiento');
  expect(await screen.findByLabelText('1 serie realizada')).toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);
  // Twenty-one seconds until the question, and one with it open.
  expect(savedResults()).toEqual([
    { duration_seconds: 22, weight: 10 },
    { duration_seconds: null, weight: null },
  ]);
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(2));
  expect(serverWorkoutSets[0]).toMatchObject({
    is_to_failure: true,
    planned_duration_seconds: null,
    duration_seconds: 22,
    weight: 10,
  });
});

it('saves a set to failure by itself at 9:59:59', async () => {
  await openWorkout([{ name: 'Plancha', sets: [{ weight: '10' }, { time: '45' }], rest: '1:30' }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await closeApp();
  await wait(35_990);
  await reopenWorkout();
  await press('Ver');
  expect(screen.getByText('9:59:53')).toBeOnTheScreen();
  await wait(5);
  expect(screen.getByText('9:59:58')).toBeOnTheScreen();
  expect(countPlayedSounds()).toBe(0);

  await wait(1);
  expect(countPlayedSounds()).toBe(1);
  expect(setLabels()).toEqual(['Serie 1, 9:59:59 × 10 kg, Hecha', 'Serie 2, 0:45, Pendiente']);
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('1:30')).toBeOnTheScreen();
});

it('never shows less than 0:00 in a set to failure when the clock of the phone goes back', async () => {
  await openOlderWorkout([{ name: 'Plancha', sets: [{}, { time: '45' }] }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  expect(screen.getByText('0:01')).toBeOnTheScreen();

  jest.setSystemTime(Date.now() - 3_600_000);
  await wait(1);
  expect(screen.getByText('0:00')).toBeOnTheScreen();
  await press('Volver');
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();
  expect(screen.getByText('0:00')).toBeOnTheScreen();
});

it('keeps the ring complete in a set to failure, and makes the time smaller from an hour on', async () => {
  await openOlderWorkout([{ name: 'Plancha', sets: [{ time: '45' }, {}] }]);
  await openExercise('Plancha');
  // A countdown that has just started has its ring complete too.
  await tap('Iniciar serie 1');
  await wait(0);
  const completeRing = readRing('de 0:45');
  const orangeHalf = expect.objectContaining({
    borderTopColor: colors.accent,
    borderRightColor: colors.accent,
  });
  expect(completeRing).toEqual([orangeHalf, orangeHalf]);
  await wait(20);
  expect(readRing('de 0:45')).not.toEqual(completeRing);
  await press('Terminar y guardar 0:20');

  await press('Iniciar serie 2');
  expect(readRing('al fallo')).toEqual(completeRing);
  // Counting the whole hour, second by second, would take too much memory.
  jest.setSystemTime(Date.now() + 3_597_000);
  await wait(1);
  expect(readRing('al fallo')).toEqual(completeRing);
  expect(screen.getByText('59:59')).toHaveStyle({ fontSize: fontSizes.stopwatch });
  await wait(1);
  expect(screen.getByText('1:00:00')).toHaveStyle({ fontSize: fontSizes.display });
  expect(readRing('al fallo')).toEqual(completeRing);
});

/** Without a time, it is to failure. */
type SetValues = { time?: string; weight?: string };
type ExerciseValues = {
  name: string;
  type?: 'Repeticiones' | 'Tiempo' | 'Cardio';
  /** The time is the number of reps in an exercise of that type. */
  sets: SetValues[];
  rest?: '0:15' | '1:30';
};

/** Creates the routine, starts it and leaves the list of exercises open. */
async function openWorkout(exercises: ExerciseValues[]) {
  await renderRouter('./app', { initialUrl: '/' });
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await press('Guardar rutina');
  await press('Editar Rutina A');
  await screen.findByDisplayValue('Rutina A');
  for (const exercise of exercises) await addExercise(exercise);
  await press('Volver');
  await press('Iniciar Rutina A');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** The clock of the workout is on the screen too, so here it is never the time of the stopwatch. */
async function openOlderWorkout(exercises: ExerciseValues[]) {
  await openWorkout(exercises);
  await wait(7_200);
}

function expectSounds(alerts: { title: string; body: string; secondsLeft?: number }[]) {
  expect(listScheduledAlerts()).toEqual(alerts.map((alert) => expect.objectContaining(alert)));
}

/** What was done in every set of the phone, in the order they were added. */
function savedResults() {
  return readFromDatabase('SELECT duration_seconds, weight FROM workout_sets ORDER BY rowid');
}

/** The colours and the turn of each half of the ring around that text, which show how much is left. */
function readRing(text: string) {
  const dial = screen.getByText(text).parent;
  return listStyles(dial!).flatMap(({ transform, borderTopColor, borderRightColor }) =>
    transform ? [{ transform, borderTopColor, borderRightColor }] : [],
  );
}

function listStyles(element: TestInstance): ViewStyle[] {
  const children = element.children.filter((child) => typeof child !== 'string');
  return [StyleSheet.flatten(element.props.style) ?? {}, ...children.flatMap(listStyles)];
}

/** The button that ends the stopwatch, with the time that it shows now. */
function savingLabel() {
  return screen.getByRole('button', { name: /^Terminar y guardar / }).props.accessibilityLabel;
}

/** The panel repeats the label of the button that opened it, and is the last one on the screen. */
async function confirm(name: string) {
  await fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
  await wait(1);
}

async function closeApp() {
  await act(async () => leaveApp());
  await screen.unmount();
}

/** Leaves the list of exercises open. */
async function reopenWorkout() {
  returnToApp();
  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');
}

async function addExercise({ name, type = 'Tiempo', sets, rest }: ExerciseValues) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('radio', { name: type }));
  await press('Continuar');
  await screen.findByRole('header', { name });
  for (const [index, { time, weight = '' }] of sets.entries()) {
    const position = index + 1;
    if (index > 0) await press('Agregar serie');
    if (type !== 'Cardio') await markAsToFailure(position, time === undefined);
    if (time) await fireEvent.changeText(screen.getByLabelText(timeLabels[type](position)), time);
    if (type === 'Cardio') continue;
    await fireEvent.changeText(screen.getByLabelText(`Peso en kg, serie ${position}`), weight);
  }
  if (rest) await press('Más descanso');
  if (rest === '0:15') {
    for (let presses = 0; presses < 5; presses++) await press('Menos descanso');
  }
  await press('Listo');
}

/**
 * A new set copies the mark of the one before. The switch is found by its label, because the one of
 * Android has no role in Jest.
 */
async function markAsToFailure(position: number, isToFailure: boolean) {
  const failureSwitch = screen.getByLabelText(`Al fallo, serie ${position}`);
  await fireEvent(failureSwitch, 'valueChange', isToFailure);
}

const timeLabels = {
  Repeticiones: (position: number) => `Repeticiones, serie ${position}`,
  Tiempo: (position: number) => `Tiempo, serie ${position}`,
  Cardio: () => 'Duración (min:s)',
};

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

/** The position, values and status of each set of the open exercise, from top to bottom. */
function setLabels() {
  return screen.getAllByLabelText(/^Serie \d+, /).map((set) => set.props.accessibilityLabel);
}

async function chooseSet(position: number) {
  await press(setLabels()[position - 1]);
}

function timeInput() {
  return screen.getByLabelText('Tiempo, toca para escribir');
}

function weightInput() {
  return screen.getByLabelText('Peso en kg, toca para escribir');
}

/** Without waiting for the time when the buttons ignore presses. */
async function tap(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await wait(1);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}
