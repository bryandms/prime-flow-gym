import { AndroidImportance } from 'expo-notifications';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { StyleSheet, type ViewStyle } from 'react-native';
import type { TestInstance } from 'test-renderer';

import { colors, fontSizes } from '@/shared/ui';

import { leaveApp, returnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import {
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import {
  answerPermissionRequest,
  changeChannel,
  countPermissionRequests,
  countPlayedSounds,
  delayAlarms,
  listScheduledAlerts,
  listShownNotifications,
  startWithNotifications,
} from '../test-support/notifications';
import { returnToVersionWithoutStopwatch } from '../test-support/previous-versions';
import { readWorkoutSets } from '../test-support/read-workout-sets';
import { startSignedIn } from '../test-support/secure-store';
import {
  loseConnection,
  serverRoutines,
  serverWorkoutExercises,
  serverWorkoutSets,
  serverWorkouts,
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

it('counts down from the target and saves the set at the end', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }] },
    { name: 'Caminadora', type: 'Cardio', sets: [{ time: '2000' }] },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');

  // Each press takes one second.
  expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
  expect(screen.getByText('0:59')).toBeOnTheScreen();
  expect(screen.getByText('de 1:00')).toBeOnTheScreen();
  await wait(21);
  expect(screen.getByText('0:38')).toBeOnTheScreen();
  await wait(37);
  expect(screen.getByText('0:01')).toBeOnTheScreen();
  await wait(1);
  expect(screen.queryByText('de 1:00')).not.toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, 1:00 × 10 kg, Hecha', 'Serie 2, 0:45, Ahora']);

  // The buttons ignore presses for a moment, because they change by themselves.
  await tap('Iniciar serie 2');
  await wait(1);
  expect(setLabels()[1]).toBe('Serie 2, 0:45, Ahora');
  await press('Iniciar serie 2');
  expect(screen.getByText('Serie 2 de 2')).toBeOnTheScreen();
  expect(screen.getByText('Serie 1: 1:00 × 10 kg completada')).toBeOnTheScreen();
  await wait(44);
  await press('Volver');

  await openExercise('Caminadora');
  await press('Iniciar serie 1');
  expect(screen.getByText('19:59')).toBeOnTheScreen();
  await wait(1_199);
  expect(setLabels()).toEqual(['Serie 1, 20:00, Hecha']);
});

it('saves the weight and the target written before starting', async () => {
  await openWorkout([{ name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }] }]);
  await openExercise('Plancha');
  await fireEvent.changeText(timeInput(), '');
  await press('Iniciar serie 1');
  expect(screen.getByText('Escribe un tiempo entre 0:01 y 9:59:59.')).toBeOnTheScreen();
  await fireEvent.changeText(timeInput(), '130');
  await fireEvent.changeText(weightInput(), '12,5');
  await press('Iniciar serie 1');
  expect(screen.getByText('de 1:30')).toBeOnTheScreen();
  await wait(90);
  expect(setLabels()).toEqual(['Serie 1, 1:30 × 12,5 kg, Hecha', 'Serie 2, 0:45, Ahora']);

  // What was planned does not change.
  await chooseSet(1);
  await press('Marcar como no hecha');
  expect(setLabels()[0]).toBe('Serie 1, 1:00 × 10 kg, Ahora');
});

it('starts the rest when the stopwatch ends', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }], rest: '1:30' },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }], rest: '0:15' },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(58);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  await wait(1);
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('1:30')).toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, 1:00, Hecha', 'Serie 2, 0:45, Pendiente']);
  await press('Saltar descanso');
  await press('Volver');
  await openExercise('Fondos');
  await press('Completar serie 1');
  await press('Saltar descanso');
  await press('Volver');

  // Not after the last pending set of the workout.
  await openExercise('Plancha');
  await press('Iniciar serie 2');
  await wait(60);
  expect(setLabels()).toEqual(['Serie 1, 1:00, Hecha', 'Serie 2, 0:45, Hecha']);
  expect(screen.queryByText(/^Descanso/)).not.toBeOnTheScreen();
});

it('corrects the time saved by the stopwatch', async () => {
  await openWorkout([{ name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }] }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(60);

  await chooseSet(1);
  expect(timeInput()).toHaveDisplayValue('1:00');
  expect(weightInput()).toHaveDisplayValue('10');
  expect(screen.queryByRole('button', { name: /^Iniciar serie/ })).not.toBeOnTheScreen();
  await fireEvent.changeText(timeInput(), '52');
  await press('Guardar corrección');
  expect(setLabels()).toEqual(['Serie 1, 0:52 × 10 kg, Hecha', 'Serie 2, 0:45, Ahora']);

  await chooseSet(1);
  await press('Marcar como no hecha');
  expect(setLabels()[0]).toBe('Serie 1, 1:00 × 10 kg, Ahora');
  await press('Iniciar serie 1');
  expect(screen.getByText('0:51')).toBeOnTheScreen();
});

it('logs a set without the stopwatch', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }], rest: '1:30' },
    { name: 'Caminadora', type: 'Cardio', sets: [{ time: '2000' }] },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  await openExercise('Plancha');
  expect(screen.queryByRole('button', { name: /^Completar serie/ })).not.toBeOnTheScreen();
  await fireEvent.changeText(timeInput(), '52');
  await press('Registrar sin cronómetro');
  expect(setLabels()).toEqual(['Serie 1, 0:52 × 10 kg, Hecha', 'Serie 2, 0:45, Pendiente']);
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await press('Volver');

  await openExercise('Caminadora');
  expect(screen.getByRole('button', { name: 'Iniciar serie 1' })).toBeOnTheScreen();
  await press('Registrar sin cronómetro');
  expect(setLabels()).toEqual(['Serie 1, 20:00, Hecha']);
  await press('Volver');

  await openExercise('Fondos');
  expect(screen.queryByRole('button', { name: /^Iniciar serie/ })).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Registrar sin cronómetro' })).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Completar serie 1' })).toBeOnTheScreen();
});

it('keeps the stopwatch open when the set cannot be saved', async () => {
  const changeError = 'No se pudo cambiar el cronómetro. Inténtalo de nuevo.';
  const saveError = 'No se pudo guardar la serie. Inténtalo de nuevo.';
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }], rest: '1:30' },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  await openExercise('Plancha');
  const acceptStart = rejectChanges('stopwatch_ends_at ON workouts');
  await chooseSet(2);
  await press('Iniciar serie 2');
  expect(screen.getByText(changeError)).toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, 1:00, Pendiente', 'Serie 2, 0:45, Ahora']);
  acceptStart();
  await chooseSet(1);
  await press('Iniciar serie 1');
  expect(screen.queryByText(changeError)).not.toBeOnTheScreen();

  const acceptSets = rejectChanges('completed_at ON workout_sets');
  await wait(61);
  expect(screen.getByText(saveError)).toBeOnTheScreen();
  expect(screen.getByText('0:00')).toBeOnTheScreen();
  expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
  await press('Terminar y guardar 1:00');
  expect(screen.getByText(saveError)).toBeOnTheScreen();
  expect(screen.getByText('0:00')).toBeOnTheScreen();

  // The other screens say it too, and try again when they open.
  await press('Volver');
  expect(screen.getByText(saveError)).toBeOnTheScreen();
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();
  await openExercise('Fondos');
  await wait(1);
  expect(screen.getByText(saveError)).toBeOnTheScreen();
  await press('Ver');
  expect(screen.getByText(saveError)).toBeOnTheScreen();

  acceptSets();
  await press('Terminar y guardar 1:00');
  expect(screen.queryByText(saveError)).not.toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, 1:00, Hecha', 'Serie 2, 0:45, Pendiente']);
});

it('pauses and resumes without counting the pause', async () => {
  const changeError = 'No se pudo cambiar el cronómetro. Inténtalo de nuevo.';
  await openWorkout([{ name: 'Plancha', sets: [{ time: '100' }, { time: '45' }] }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(20);
  expect(screen.getByText('0:39')).toBeOnTheScreen();
  expect(screen.queryByText('En pausa')).not.toBeOnTheScreen();

  await press('Pausar');
  expect(screen.getByText('En pausa')).toBeOnTheScreen();
  await wait(300);
  expect(screen.getByText('0:39')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Terminar y guardar 0:21' })).toBeOnTheScreen();
  await press('Volver');
  expect(screen.getByText('En pausa')).toBeOnTheScreen();
  expect(screen.queryByText('Cronómetro')).not.toBeOnTheScreen();
  expect(screen.getByText('0:39')).toBeOnTheScreen();
  await press('Ver');

  const acceptChanges = rejectChanges('stopwatch_ends_at ON workouts');
  await press('Reanudar');
  expect(screen.getByText(changeError)).toBeOnTheScreen();
  expect(screen.getByText('En pausa')).toBeOnTheScreen();
  acceptChanges();
  // The second press of a double press falls on the button that takes its place.
  await tap('Reanudar');
  await tap('Pausar');
  await wait(1);
  expect(screen.queryByText(changeError)).not.toBeOnTheScreen();
  expect(screen.queryByText('En pausa')).not.toBeOnTheScreen();
  expect(screen.getByText('0:38')).toBeOnTheScreen();

  await wait(37);
  expect(screen.getByText('0:01')).toBeOnTheScreen();
  await wait(1);
  expect(setLabels()).toEqual(['Serie 1, 1:00, Hecha', 'Serie 2, 0:45, Ahora']);
});

it('saves the time done when finishing early', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }], rest: '1:30' },
    { name: 'Caminadora', type: 'Cardio', sets: [{ time: '2000' }] },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(10);
  await press('Pausar');
  await wait(300);
  await press('Reanudar');
  await wait(10);
  // Eleven seconds before the pause, which starts at once, and eleven after it.
  await tap('Terminar y guardar 0:22');
  // The second press of a double press falls on the rest.
  await wait(0);
  await tap('Saltar descanso');
  await wait(1);
  expect(setLabels()).toEqual(['Serie 1, 0:22 × 10 kg, Hecha', 'Serie 2, 0:45, Pendiente']);
  expect(screen.getByText('1:29')).toBeOnTheScreen();

  // While paused too, and a set never has less than a second.
  await press('Volver');
  await openExercise('Caminadora');
  await tap('Iniciar serie 1');
  await wait(0.6);
  await press('Pausar');
  await press('Terminar y guardar 0:01');
  expect(setLabels()).toEqual(['Serie 1, 0:01, Hecha']);
});

it('keeps a running or paused stopwatch after reopening the app', async () => {
  await openWorkout([{ name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }] }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');

  // The timers of the app stop in the background, but the clock does not.
  await act(async () => leaveApp());
  jest.setSystemTime(Date.now() + 20_000);
  await act(async () => returnToApp());
  await wait(1);
  expect(screen.getByText('0:38')).toBeOnTheScreen();

  await closeApp();
  await wait(10);
  await reopenWorkout();
  expect(screen.getByText('0:27')).toBeOnTheScreen();
  await press('Ver');
  expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
  await press('Pausar');
  expect(screen.getByText('0:26')).toBeOnTheScreen();

  await closeApp();
  await wait(3_600);
  await reopenWorkout();
  expect(screen.getByText('En pausa')).toBeOnTheScreen();
  expect(screen.getByText('0:26')).toBeOnTheScreen();
  await press('Ver');
  await press('Terminar y guardar 0:34');
  expect(setLabels()[0]).toBe('Serie 1, 0:34 × 10 kg, Hecha');
});

it('saves the set with its real end when it ended with the app closed', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100', weight: '10' }], rest: '1:30' },
    { name: 'Lateral', sets: [{ time: '30' }], rest: '0:15' },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  await act(async () => disconnectNetwork());
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await closeApp();
  const end = Date.now() + 59_000;
  await wait(100);

  returnToApp();
  await renderRouter('./app', { initialUrl: '/' });
  // Saved already in the first screen.
  await screen.findByLabelText('Progreso: 1 de 3 ejercicios resueltos');
  const [completedSet] = readFromDatabase(
    'SELECT completed_at FROM workout_sets WHERE completed_at IS NOT NULL',
  );
  expect(Math.abs(Date.parse(String(completedSet.completed_at)) - end)).toBeLessThan(500);
  await press('Continuar entrenamiento');
  expect(screen.queryByText('Cronómetro')).not.toBeOnTheScreen();
  // It rests since the set ended, 42 seconds ago.
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('0:48')).toBeOnTheScreen();
  await openExercise('Plancha');
  expect(setLabels()).toEqual(['Serie 1, 1:00 × 10 kg, Hecha']);
  await press('Volver');

  // The app stays in the background, and the rest ends there too.
  await openExercise('Lateral');
  await press('Iniciar serie 1');
  await act(async () => leaveApp());
  jest.setSystemTime(Date.now() + 60_000);
  await act(async () => returnToApp());
  await wait(1);
  expect(setLabels()).toEqual(['Serie 1, 0:30, Hecha']);
  expect(screen.getByText('Descanso terminado')).toBeOnTheScreen();
});

it('saves the set in the list of routines, on returning offline or with the app open', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }], rest: '1:30' },
    { name: 'Lateral', sets: [{ time: '30' }] },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  const end = Date.now() + 59_000;
  await press('Volver');
  await press('Volver');
  loseConnection();
  await act(async () => disconnectNetwork());

  await act(async () => leaveApp());
  await wait(100);
  expect(listShownNotifications()).toEqual([expect.objectContaining({ title: 'Serie terminada' })]);
  await act(async () => returnToApp());
  await wait(1);
  expect(screen.getByLabelText('Progreso: 1 de 3 ejercicios resueltos')).toBeOnTheScreen();
  expect(listShownNotifications()).toEqual([]);
  const [completedSet] = readFromDatabase(
    'SELECT completed_at FROM workout_sets WHERE completed_at IS NOT NULL',
  );
  expect(Math.abs(Date.parse(String(completedSet.completed_at)) - end)).toBeLessThan(500);

  await press('Continuar entrenamiento');
  await openExercise('Lateral');
  await press('Iniciar serie 1');
  await press('Volver');
  await press('Volver');
  expect(screen.getByLabelText('Progreso: 1 de 3 ejercicios resueltos')).toBeOnTheScreen();
  await wait(28);
  expect(screen.getByLabelText('Progreso: 2 de 3 ejercicios resueltos')).toBeOnTheScreen();
});

it('keeps the notification when the connection returns in the background', async () => {
  const setAlert = expect.objectContaining({ title: 'Serie terminada' });
  await openWorkout([{ name: 'Plancha', sets: [{ time: '100' }, { time: '45' }] }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await press('Volver');
  await press('Volver');
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());
  await act(async () => leaveApp());
  await wait(60);
  expect(listShownNotifications()).toEqual([setAlert]);

  // The download brings a change, so the list loads again.
  const updatedAt = new Date().toISOString();
  Object.assign(serverRoutines[0], { name: 'Rutina B', updated_at: updatedAt });
  recoverRequests();
  await act(async () => reconnectNetwork());
  expect(await screen.findByText('Rutina B')).toBeOnTheScreen();
  await wait(1);
  expect(listShownNotifications()).toEqual([setAlert]);
  expect(savedResults()[0]).toEqual({ duration_seconds: null, weight: null });

  await act(async () => returnToApp());
  await wait(1);
  expect(listShownNotifications()).toEqual([]);
  expect(savedResults()[0]).toEqual({ duration_seconds: 60, weight: null });
});

it('ignores a press on the rest that takes the place of the stopwatch in the list', async () => {
  await openWorkout([{ name: 'Plancha', sets: [{ time: '100' }, { time: '45' }], rest: '1:30' }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await press('Volver');
  await wait(58);
  expect(screen.getByRole('button', { name: 'Saltar descanso' })).toBeOnTheScreen();
  // Meant for "Ver", which was there until now.
  await tap('Saltar descanso');
  await wait(1);
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('1:29')).toBeOnTheScreen();

  await press('Saltar descanso');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
});

it('shows the stopwatch in the list and in other exercises', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }] },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  expect(screen.queryByText('Cronómetro')).not.toBeOnTheScreen();

  await press('Volver');
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();
  expect(screen.getAllByText('Plancha')).toHaveLength(2);
  expect(screen.getByText('0:58')).toBeOnTheScreen();
  await press('Ver');
  expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
  expect(screen.getByText('0:57')).toBeOnTheScreen();
  await press('Volver');

  await openExercise('Fondos');
  expect(setLabels()).toEqual(['Serie 1, 12 reps, Ahora']);
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();
  expect(screen.getByText('Plancha')).toBeOnTheScreen();
  expect(screen.getByText('0:56')).toBeOnTheScreen();
  await press('Ver');
  expect(screen.getByRole('header', { name: 'Plancha' })).toBeOnTheScreen();
  expect(screen.getByText('0:55')).toBeOnTheScreen();
  await press('Volver');
  expect(screen.getByRole('header', { name: 'Elige un ejercicio' })).toBeOnTheScreen();

  // The set is also saved from the other screens.
  await wait(55);
  expect(screen.queryByText('Cronómetro')).not.toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Plancha, 1 de 2 series, En curso' }),
  ).toBeOnTheScreen();
  await openExercise('Plancha');
  await press('Iniciar serie 2');
  await press('Volver');
  await openExercise('Fondos');
  await wait(43);
  expect(screen.queryByText('Cronómetro')).not.toBeOnTheScreen();
  await press('Volver');
  expect(screen.getByRole('button', { name: 'Plancha, 2 de 2 series, Hecho' })).toBeOnTheScreen();
});

it('allows only one stopwatch at a time', async () => {
  const message = 'Ya hay un cronómetro en marcha.';
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }] },
    { name: 'Lateral', sets: [{ time: '30' }, { time: '30' }, { time: '20' }] },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await press('Volver');
  await openExercise('Lateral');
  expect(screen.queryByText(message)).not.toBeOnTheScreen();
  await press('Iniciar serie 1');
  expect(screen.getByText(message)).toBeOnTheScreen();
  expect(screen.getByText('Plancha')).toBeOnTheScreen();
  expect(screen.getByText('0:57')).toBeOnTheScreen();
  await press('Registrar sin cronómetro');
  expect(setLabels()[0]).toBe('Serie 1, 0:30, Hecha');
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();

  await press('Ver');
  await press('Pausar');
  await press('Volver');
  await openExercise('Lateral');
  await press('Iniciar serie 2');
  expect(screen.getByText(message)).toBeOnTheScreen();
  expect(screen.getByText('En pausa')).toBeOnTheScreen();

  await press('Ver');
  await press('Reanudar');
  await press('Volver');
  await openExercise('Lateral');
  await press('Iniciar serie 2');
  expect(screen.getByText(message)).toBeOnTheScreen();
  await wait(60);
  expect(screen.queryByText(message)).not.toBeOnTheScreen();
  await press('Iniciar serie 2');
  expect(screen.getByText('Serie 2 de 3')).toBeOnTheScreen();
  expect(screen.getByText('0:29')).toBeOnTheScreen();
});

it('ends the rest when the stopwatch starts', async () => {
  await openWorkout([
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }, { time: '12' }], rest: '1:30' },
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }] },
  ]);
  await openExercise('Fondos');
  await press('Completar serie 1');
  await press('Volver');
  await openExercise('Plancha');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();

  await press('Iniciar serie 1');
  expect(screen.getByText('0:59')).toBeOnTheScreen();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  await press('Volver');
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();

  // Logging a set by hand meanwhile starts its rest, which the stopwatch replaces at its end.
  await openExercise('Fondos');
  await press('Completar serie 2');
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await press('Ver');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('Fondos')).toBeOnTheScreen();
  await wait(60);
  expect(setLabels()[0]).toBe('Serie 1, 1:00, Hecha');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
});

it('sounds at the end of the set and of its rest, also with the app closed', async () => {
  const setAlert = { title: 'Serie terminada', body: 'Plancha', channel: 'Fin de la serie' };
  const restAlert = { title: 'Descanso terminado', body: 'Plancha', channel: 'Fin del descanso' };
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }, { time: '30' }], rest: '1:30' },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  expect(listScheduledAlerts()).toEqual([
    { ...setAlert, delivery: 'alarmClock', secondsLeft: 59 },
    { ...restAlert, delivery: 'alarmClock', secondsLeft: 149 },
  ]);

  await closeApp();
  await wait(58);
  expect(countPlayedSounds()).toBe(0);
  await wait(1);
  expect(countPlayedSounds()).toBe(1);
  expect(listShownNotifications()).toEqual([setAlert]);
  await wait(90);
  expect(countPlayedSounds()).toBe(2);
  expect(listShownNotifications()).toEqual([setAlert, restAlert]);
  // The set was seen on returning. The rest waits for the user to continue.
  await reopenWorkout();
  expect(listShownNotifications()).toEqual([restAlert]);
  await wait(300);
  expect(countPlayedSounds()).toBe(2);
  await press('Continuar');
  expect(listShownNotifications()).toEqual([]);

  // With the app in the background, saving the set would remove the notification.
  await openExercise('Plancha');
  await press('Iniciar serie 2');
  await act(async () => leaveApp());
  await wait(60);
  expect(countPlayedSounds()).toBe(3);
  expect(listShownNotifications()).toEqual([setAlert]);
  await act(async () => returnToApp());
  await wait(1);
  expect(listShownNotifications()).toEqual([]);
  expect(listScheduledAlerts()).toEqual([expect.objectContaining(restAlert)]);
  await press('Saltar descanso');

  // After the last set there is no rest. The set is saved before a late alarm, which still sounds.
  delayAlarms(1);
  await press('Iniciar serie 3');
  expect(listScheduledAlerts()).toEqual([{ ...setAlert, delivery: 'alarmClock', secondsLeft: 29 }]);
  await wait(29);
  expect(setLabels()[2]).toBe('Serie 3, 0:30, Hecha');
  expect(countPlayedSounds()).toBe(3);
  await wait(1);
  expect(countPlayedSounds()).toBe(4);
  expect(listShownNotifications()).toEqual([]);

  // Each channel has its own settings.
  delayAlarms(0);
  await press('Agregar serie');
  changeChannel('Fin de la serie', { importance: AndroidImportance.NONE });
  await press('Iniciar serie 4');
  await wait(60);
  expect(setLabels()[3]).toBe('Serie 4, 0:30, Hecha');
  expect(countPlayedSounds()).toBe(4);
});

it('schedules the rest of a set logged by hand only if it ends before the stopwatch', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }] },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }], rest: '1:30' },
    { name: 'Remo', type: 'Repeticiones', sets: [{ time: '12' }], rest: '0:15' },
  ]);
  const setAlert = { title: 'Serie terminada', body: 'Plancha' };
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await press('Volver');

  // At its end, the stopwatch replaces this rest, so it never ends.
  await openExercise('Fondos');
  await press('Completar serie 1');
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  expectSounds([{ ...setAlert, secondsLeft: 57 }]);
  await press('Volver');

  await openExercise('Remo');
  await press('Completar serie 1');
  expectSounds([
    { title: 'Descanso terminado', body: 'Remo', secondsLeft: 14 },
    { ...setAlert, secondsLeft: 55 },
  ]);
  await wait(300);
  expect(countPlayedSounds()).toBe(2);
});

it('moves or cancels the sound when pausing, resuming or finishing early', async () => {
  const setAlert = { title: 'Serie terminada', body: 'Plancha' };
  const restAlert = { title: 'Descanso terminado', body: 'Plancha' };
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }], rest: '1:30' },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await press('Pausar');
  expect(listScheduledAlerts()).toEqual([]);
  await wait(300);
  expect(countPlayedSounds()).toBe(0);
  await press('Reanudar');
  expectSounds([
    { ...setAlert, secondsLeft: 58 },
    { ...restAlert, secondsLeft: 148 },
  ]);

  // What follows the set depends on whether another one is pending.
  await press('Volver');
  await openExercise('Fondos');
  await press('Completar serie 1');
  expectSounds([setAlert]);
  await press('Agregar serie');
  expectSounds([setAlert, restAlert]);
  await press('Quitar serie');
  expectSounds([setAlert]);
  await chooseSet(1);
  await press('Marcar como no hecha');
  expectSounds([setAlert, restAlert]);

  await press('Ver');
  await press('Terminar y guardar 0:09');
  expectSounds([{ ...restAlert, secondsLeft: 89 }]);
  await press('Saltar descanso');
  await wait(300);
  expect(countPlayedSounds()).toBe(0);
  expect(listShownNotifications()).toEqual([]);
});

it('saves the time done when finishing the workout, and nothing when discarding it', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }], rest: '1:30' },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(20);
  await press('Finalizar');
  expect(screen.getByText(/Se guardará lo que ya hiciste\.$/)).toBeOnTheScreen();
  await confirm('Finalizar entrenamiento');
  expect(await screen.findByLabelText('1 serie realizada')).toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);
  // Twenty-one seconds until the question, and one with it open.
  expect(savedResults()).toEqual([
    { duration_seconds: 22, weight: 10 },
    { duration_seconds: null, weight: null },
  ]);
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(2));
  expect(serverWorkoutSets[0]).toMatchObject({ duration_seconds: 22, weight: 10 });
  await press('Listo');

  // Paused, and from the list.
  await press('Iniciar Rutina A');
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await press('Pausar');
  await wait(300);
  await press('Volver');
  await press('Finalizar entrenamiento');
  await confirm('Finalizar entrenamiento');
  expect(await screen.findByLabelText('1 serie realizada')).toBeOnTheScreen();
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(4));
  expect(serverWorkoutSets[2]).toMatchObject({ duration_seconds: 1, weight: 10 });
  await press('Listo');

  await press('Iniciar Rutina A');
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await press('Volver');
  await press('Descartar entrenamiento');
  await confirm('Descartar entrenamiento');
  expect(screen.getByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);
  await wait(300);
  expect(countPlayedSounds()).toBe(0);
  expect(savedResults()).toHaveLength(4);
});

it('stops the stopwatch when the workout was finished on another device', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }], rest: '1:30' },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  expect(listScheduledAlerts()).toHaveLength(2);

  finishElsewhere();
  await act(async () => leaveApp());
  await act(async () => returnToApp());
  await wait(1);
  const finishedSets = ['Serie 1, 0:50, Hecha', 'Serie 2, 0:50, Hecha'];
  expect(setLabels()).toEqual(finishedSets);
  expect(screen.queryByText('de 1:00')).not.toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);
  await press('Volver');
  expect(screen.queryByText('Cronómetro')).not.toBeOnTheScreen();

  // Its end changes nothing.
  await wait(300);
  expect(countPlayedSounds()).toBe(0);
  await openExercise('Plancha');
  expect(setLabels()).toEqual(finishedSets);
  expect(serverWorkoutSets.map(({ duration_seconds }) => duration_seconds)).toEqual([50, 50, null]);
});

it('asks for the notification permission when the first stopwatch starts', async () => {
  startWithNotifications({ isAllowed: false });
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '100' }] },
    { name: 'Lateral', sets: [{ time: '30' }, { time: '30' }], rest: '1:30' },
  ]);
  await openExercise('Plancha');
  expect(countPermissionRequests()).toBe(0);
  await press('Iniciar serie 1');
  expect(countPermissionRequests()).toBe(1);
  // The stopwatch does not wait for the answer.
  expect(screen.getByText('0:59')).toBeOnTheScreen();
  await answer('dismissed');
  expect(listScheduledAlerts()).toEqual([]);
  await wait(60);
  expect(setLabels()[0]).toBe('Serie 1, 1:00, Hecha');
  expect(countPlayedSounds()).toBe(0);
  await press('Volver');

  // It asks again until the user answers once, also when a rest starts after the set.
  await openExercise('Lateral');
  await press('Iniciar serie 1');
  expect(countPermissionRequests()).toBe(2);
  await answer('dismissed');
  await press('Terminar y guardar 0:01');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(countPermissionRequests()).toBe(3);
  await answer('dismissed');
  await press('Saltar descanso');
  await press('Iniciar serie 2');
  expect(countPermissionRequests()).toBe(4);
  await answer('accepted');
  expectSounds([
    { title: 'Serie terminada', body: 'Lateral', secondsLeft: 29 },
    { title: 'Descanso terminado', body: 'Lateral', secondsLeft: 119 },
  ]);
  await press('Terminar y guardar 0:01');
  await press('Volver');
  await openExercise('Plancha');
  await press('Iniciar serie 2');
  expect(countPermissionRequests()).toBe(4);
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
  await wait(3_598);
  expect(readRing('al fallo')).toEqual(completeRing);
  expect(screen.getByText('59:59')).toHaveStyle({ fontSize: fontSizes.stopwatch });
  await wait(1);
  expect(screen.getByText('1:00:00')).toHaveStyle({ fontSize: fontSizes.display });
  expect(readRing('al fallo')).toEqual(completeRing);
});

it('keeps workouts and pending changes when updating from the previous version', async () => {
  await openWorkout([{ name: 'Plancha', sets: [{ time: '100' }, { time: '45' }], rest: '1:30' }]);
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());
  await openExercise('Plancha');
  await fireEvent.changeText(timeInput(), '50');
  await press('Registrar sin cronómetro');
  await press('Finalizar');
  await confirm('Finalizar entrenamiento');
  await press('Listo');
  await press('Iniciar Rutina A');
  await openExercise('Plancha');
  await press('Registrar sin cronómetro');
  await closeApp();
  returnToVersionWithoutStopwatch();

  await reopenWorkout();
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  await openExercise('Plancha');
  await press('Saltar descanso');
  expect(setLabels()).toEqual(['Serie 1, 1:00, Hecha', 'Serie 2, 0:45, Ahora']);
  await press('Iniciar serie 2');
  await wait(45);
  expect(setLabels()[1]).toBe('Serie 2, 0:45, Hecha');
  await press('Volver');
  await press('Finalizar entrenamiento');
  await press('Listo');

  expect(serverWorkouts).toEqual([]);
  recoverRequests();
  await act(async () => reconnectNetwork());
  await waitFor(() => expect(serverWorkouts).toHaveLength(2));
  expect(serverWorkoutSets.map(({ duration_seconds }) => duration_seconds)).toEqual([
    50,
    null,
    60,
    45,
  ]);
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

async function answer(...[value]: Parameters<typeof answerPermissionRequest>) {
  await act(async () => answerPermissionRequest(value));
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

/** This device was restored: another one finished its open workout, with every set done. */
function finishElsewhere() {
  const [workout] = readFromDatabase('SELECT * FROM workouts') as typeof serverWorkouts;
  const finishedAt = new Date().toISOString();
  serverWorkouts.push({ ...workout, finished_at: finishedAt });
  serverWorkoutExercises.push(
    ...(readFromDatabase('SELECT * FROM workout_exercises') as typeof serverWorkoutExercises),
  );
  const sets = readWorkoutSets();
  serverWorkoutSets.push(
    ...sets.map((set) => ({
      ...set,
      reps: set.planned_reps,
      duration_seconds: set.planned_duration_seconds === null ? null : 50,
      completed_at: finishedAt,
    })),
  );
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

/** Makes every change of that column fail, until the returned function is called. */
function rejectChanges(column: string) {
  runOnDatabase(`
    CREATE TRIGGER reject_changes BEFORE UPDATE OF ${column}
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);
  return () => runOnDatabase('DROP TRIGGER reject_changes');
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
