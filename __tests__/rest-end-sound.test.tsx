import { AndroidImportance } from 'expo-notifications';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { PermissionsAndroid } from 'react-native';

import {
  leaveAndReturnToApp,
  leaveApp,
  returnToApp,
  startInForeground,
} from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { readFromDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import {
  answerPermissionRequest,
  breakNotifications,
  changeChannels,
  countPermissionRequests,
  countPlayedSounds,
  holdScheduling,
  listScheduledAlerts,
  listShownNotifications,
  startWithNotifications,
  turnOffNotifications,
} from '../test-support/notifications';
import { readWorkoutSets } from '../test-support/read-workout-sets';
import { startSignedIn } from '../test-support/secure-store';
import {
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

it('schedules the sound for the end of the rest', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  expect(listScheduledAlerts()).toEqual([]);

  await press('Completar serie 1');

  expect(screen.getByText('1:29')).toBeOnTheScreen();
  const alert = {
    title: 'Descanso terminado',
    body: 'Press de banca',
    channel: 'Fin del descanso',
  };
  expect(listScheduledAlerts()).toEqual([{ ...alert, delivery: 'alarmClock', secondsLeft: 89 }]);

  await closeApp();
  await wait(88);
  expect(countPlayedSounds()).toBe(0);
  await wait(1);
  expect(countPlayedSounds()).toBe(1);
  expect(listShownNotifications()).toEqual([alert]);
  await wait(300);
  expect(countPlayedSounds()).toBe(1);
});

it('moves the sound when the rest is changed, restarted or replaced', async () => {
  await openWorkout([
    { name: 'Press de banca', rest: '1:30', setCount: 3 },
    { name: 'Fondos', rest: '0:15', setCount: 1 },
    { name: 'Aperturas', setCount: 1 },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');

  await press('+15 s');
  expect(screen.getByText('1:43')).toBeOnTheScreen();
  expectOnlySound({ body: 'Press de banca', secondsLeft: 103 });
  await press('−15 s');
  expect(screen.getByText('1:27')).toBeOnTheScreen();
  expectOnlySound({ body: 'Press de banca', secondsLeft: 87 });
  await press('Reiniciar');
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });

  // The phone is slow with the first change, so the second one arrives before it ends.
  const resumeScheduling = holdScheduling();
  await press('+15 s');
  await press('+15 s');
  expect(screen.getByText('1:57')).toBeOnTheScreen();
  await act(async () => resumeScheduling());
  expectOnlySound({ body: 'Press de banca', secondsLeft: 117 });

  await press('Volver');
  await openExercise('Fondos');
  await press('Completar serie 1');
  expect(screen.getByText('0:14')).toBeOnTheScreen();
  expectOnlySound({ body: 'Fondos', secondsLeft: 14 });

  await press('Volver');
  await wait(300);
  expect(countPlayedSounds()).toBe(1);

  // An exercise without rest time ends the rest.
  await openExercise('Press de banca');
  await press('Continuar');
  await press('Completar serie 2');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });
  await press('Volver');
  await openExercise('Aperturas');
  await press('Completar serie 1');
  expect(listScheduledAlerts()).toEqual([]);
});

it('does not sound when removing time ends the rest', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '0:15', setCount: 2 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 14 });

  await press('−15 s');
  expect(screen.getByText('Descanso terminado')).toBeOnTheScreen();
  await wait(300);
  expect(countPlayedSounds()).toBe(0);
  expect(listShownNotifications()).toEqual([]);
});

it('cancels the sound when the rest is skipped', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 3 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });
  await press('Saltar descanso');
  expect(listScheduledAlerts()).toEqual([]);

  await press('Completar serie 2');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });
  await press('Volver');
  await press('Saltar descanso');
  expect(listScheduledAlerts()).toEqual([]);
  await wait(300);
  expect(countPlayedSounds()).toBe(0);
});

it('cancels the sound when the workout is finished or discarded', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });
  await press('Volver');
  await press('Finalizar entrenamiento');
  await confirm('Finalizar entrenamiento');
  expect(listScheduledAlerts()).toEqual([]);
  await press('Listo');

  await press('Iniciar Rutina A');
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });
  await press('Volver');
  await press('Descartar entrenamiento');
  await confirm('Descartar entrenamiento');
  expect(screen.getByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);
  await wait(300);
  expect(countPlayedSounds()).toBe(0);
});

it('cancels the sound when the last pending set is removed or the workout was finished on another device', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 1 }]);
  await openExercise('Press de banca');
  await press('Agregar serie');
  await chooseSet(1);
  await press('Completar serie 1');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });
  await chooseSet(2);
  await press('Quitar serie');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);

  await press('Agregar serie');
  await press('Agregar serie');
  await press('Completar serie 3');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });
  finishElsewhere();
  await act(async () => leaveAndReturnToApp());
  await wait(1);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);
  await wait(300);
  expect(countPlayedSounds()).toBe(0);
});

it('removes the notification when the user continues or completes another set', async () => {
  const notification = expect.objectContaining({ title: 'Descanso terminado' });
  await openWorkout([{ name: 'Press de banca', rest: '0:15', setCount: 4 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await closeApp();
  await wait(60);
  expect(listShownNotifications()).toEqual([notification]);
  await reopenApp();
  await press('Continuar entrenamiento');
  await openExercise('Press de banca');
  expect(listShownNotifications()).toEqual([notification]);
  await press('Continuar');
  expect(listShownNotifications()).toEqual([]);

  await press('Completar serie 2');
  await restOutsideApp();
  expect(listShownNotifications()).toEqual([notification]);
  await chooseSet(3);
  await press('Completar serie 3');
  expect(listShownNotifications()).toEqual([]);

  await restOutsideApp();
  expect(listShownNotifications()).toEqual([notification]);
  await press('+15 s');
  expect(listShownNotifications()).toEqual([]);
  expectOnlySound({ body: 'Press de banca', secondsLeft: 14 });
});

it('plays the sound without a banner while the app is open', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '0:15', setCount: 3 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await wait(13);
  expect(screen.getByText('0:01')).toBeOnTheScreen();
  expect(countPlayedSounds()).toBe(0);

  await wait(1);
  expect(screen.getByText('Descanso terminado')).toBeOnTheScreen();
  expect(countPlayedSounds()).toBe(1);
  expect(listShownNotifications()).toEqual([]);
  await wait(300);
  expect(countPlayedSounds()).toBe(1);

  await press('Continuar');
  await press('Completar serie 2');
  await restOutsideApp();
  expect(countPlayedSounds()).toBe(2);
  expect(listShownNotifications()).toHaveLength(1);
});

it('follows the sound settings of the phone while the app is open', async () => {
  const { NONE, MIN, LOW, DEFAULT, HIGH } = AndroidImportance;
  await openWorkout([{ name: 'Press de banca', rest: '0:15', setCount: 9 }]);
  await openExercise('Press de banca');

  async function countSoundsOfRest(position: number) {
    const previousCount = countPlayedSounds();
    await press(`Completar serie ${position}`);
    await wait(20);
    await press('Continuar');
    return countPlayedSounds() - previousCount;
  }

  expect(await countSoundsOfRest(1)).toBe(1);
  changeChannels({ importance: NONE });
  expect(await countSoundsOfRest(2)).toBe(0);
  changeChannels({ importance: MIN });
  expect(await countSoundsOfRest(3)).toBe(0);
  changeChannels({ importance: LOW });
  expect(await countSoundsOfRest(4)).toBe(0);
  changeChannels({ importance: DEFAULT });
  expect(await countSoundsOfRest(5)).toBe(1);
  changeChannels({ importance: HIGH, sound: null });
  expect(await countSoundsOfRest(6)).toBe(0);
  changeChannels({ sound: 'custom' });
  expect(await countSoundsOfRest(7)).toBe(1);

  // It sounds when the settings cannot be read.
  changeChannels({ sound: null });
  await press('Completar serie 8');
  const previousCount = countPlayedSounds();
  breakNotifications();
  await wait(20);
  expect(countPlayedSounds()).toBe(previousCount + 1);
  expect(listShownNotifications()).toEqual([]);
});

it('does not sound with the app open when the notifications of the app are off', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '0:15', setCount: 3 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 14 });
  turnOffNotifications();
  await wait(20);
  expect(screen.getByText('Descanso terminado')).toBeOnTheScreen();
  expect(countPlayedSounds()).toBe(0);

  // It sounds when the settings cannot be read.
  startWithNotifications();
  await press('Continuar');
  await press('Completar serie 2');
  turnOffNotifications();
  breakNotifications();
  await wait(20);
  expect(countPlayedSounds()).toBe(1);
});

it('asks for permission when the first rest starts, and not before', async () => {
  startWithNotifications({ isAllowed: false });
  await openWorkout([
    { name: 'Aperturas', setCount: 1 },
    { name: 'Press de banca', rest: '1:30', setCount: 4 },
  ]);
  await openExercise('Aperturas');
  await press('Completar serie 1');
  await press('Volver');
  await openExercise('Press de banca');
  expect(countPermissionRequests()).toBe(0);

  await press('Completar serie 1');
  expect(countPermissionRequests()).toBe(1);
  // The rest does not wait for the answer.
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await press('+15 s');
  expect(screen.getByText('1:43')).toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);
  await answer('accepted');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 103 });
  await press('Saltar descanso');
  await press('Completar serie 2');
  expect(countPermissionRequests()).toBe(1);

  // As if the app was installed again, but the rest ends before the answer.
  await press('Saltar descanso');
  startSignedIn();
  startWithNotifications({ isAllowed: false });
  await press('Completar serie 3');
  expect(countPermissionRequests()).toBe(1);
  await press('Saltar descanso');
  await answer('accepted');
  expect(listScheduledAlerts()).toEqual([]);
});

it('asks for permission again until the user answers once', async () => {
  startWithNotifications({ isAllowed: false });
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 7 }]);
  await openExercise('Press de banca');
  const repairNotifications = breakNotifications();
  await completeAndSkip(1);
  expect(countPermissionRequests()).toBe(0);
  repairNotifications();
  await completeAndSkip(2);
  expect(countPermissionRequests()).toBe(1);
  // The question is still open.
  await completeAndSkip(3);
  expect(countPermissionRequests()).toBe(1);

  await closeApp();
  await reopenApp();
  await press('Continuar entrenamiento');
  await openExercise('Press de banca');
  await completeAndSkip(4);
  expect(countPermissionRequests()).toBe(2);
  await answer('refused');
  await completeAndSkip(5);
  expect(countPermissionRequests()).toBe(2);

  // Already answered and allowed, but the phone does not have the channel.
  startWithNotifications({ isAllowed: true });
  await press('Completar serie 6');
  expect(listScheduledAlerts()).toEqual([
    expect.objectContaining({ channel: 'Fin del descanso', secondsLeft: 89 }),
  ]);
});

it('asks for permission again when the user closed the question without answering', async () => {
  startWithNotifications({ isAllowed: false });
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 5 }]);
  await openExercise('Press de banca');
  await completeAndSkip(1);
  await answer('dismissed');
  await completeAndSkip(2);
  expect(countPermissionRequests()).toBe(2);
  await answer('dismissedAsDenied');
  await press('Completar serie 3');
  expect(countPermissionRequests()).toBe(3);
  expect(listScheduledAlerts()).toEqual([]);
  await answer('accepted');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });

  // Once it was accepted, it respects what the user changes in the settings.
  turnOffNotifications();
  await press('Saltar descanso');
  await completeAndSkip(4);
  expect(countPermissionRequests()).toBe(3);
});

it('does not ask before Android 13, where the permission does not exist', async () => {
  startWithNotifications({ isAllowed: false, androidVersion: 32 });
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await expectWorkingRest();
  expect(PermissionsAndroid.request).not.toHaveBeenCalled();
});

it('asks from Android 13 on', async () => {
  startWithNotifications({ isAllowed: false, androidVersion: 33 });
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expect(countPermissionRequests()).toBe(1);
});

it('asks once on iOS', async () => {
  startWithNotifications({ isAllowed: false, system: 'ios' });
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 3 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expect(countPermissionRequests()).toBe(1);
  await answer('refused');
  await press('Saltar descanso');
  await press('Completar serie 2');
  await expectWorkingRest();
  expect(countPermissionRequests()).toBe(1);
});

it('keeps the rest working without permission or when the sound cannot be scheduled', async () => {
  startWithNotifications({ isAllowed: false });
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 5 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await answer('refused');
  await expectWorkingRest();
  await press('Completar serie 2');
  await expectWorkingRest();
  // It does not ask again, not even after reopening the app.
  await closeApp();
  await reopenApp();
  await press('Continuar entrenamiento');
  await openExercise('Press de banca');
  await press('Completar serie 3');
  expect(countPermissionRequests()).toBe(1);
  await wait(300);
  expect(screen.getByText('Descanso terminado')).toBeOnTheScreen();
  expect(countPlayedSounds()).toBe(0);
  await press('Continuar');

  startWithNotifications();
  breakNotifications();
  await press('Completar serie 4');
  await expectWorkingRest();

  // The previous end does not sound when the new one cannot be scheduled.
  await chooseSet(4);
  await press('Marcar como no hecha');
  startWithNotifications();
  await press('Completar serie 4');
  expectOnlySound({ body: 'Press de banca', secondsLeft: 89 });
  breakNotifications();
  await press('+15 s');
  expect(screen.getByText('1:43')).toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);
});

type ExerciseValues = { name: string; rest?: '0:15' | '1:30'; setCount: number };

/** Creates the routine, starts it and leaves the list of exercises open. Each set has 12 reps. */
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

async function addExercise({ name, rest, setCount }: ExerciseValues) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await press('Continuar');
  await screen.findByRole('header', { name });
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '12');
  for (let count = 1; count < setCount; count++) await press('Agregar serie');
  if (rest) await press('Más descanso');
  if (rest === '0:15') {
    for (let presses = 0; presses < 5; presses++) await press('Menos descanso');
  }
  await press('Listo');
}

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

async function completeAndSkip(position: number) {
  await press(`Completar serie ${position}`);
  await press('Saltar descanso');
}

async function answer(...[value]: Parameters<typeof answerPermissionRequest>) {
  await act(async () => answerPermissionRequest(value));
}

async function closeApp() {
  await act(async () => leaveApp());
  await screen.unmount();
}

async function reopenApp() {
  returnToApp();
  await renderRouter('./app', { initialUrl: '/' });
}

/** The rest ends meanwhile. */
async function restOutsideApp() {
  await act(async () => leaveApp());
  await wait(60);
  await act(async () => returnToApp());
  await wait(1);
}

async function chooseSet(position: number) {
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^Serie ${position}, `) }));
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
  serverWorkoutSets.push(...sets.map((set) => ({ ...set, reps: 9, completed_at: finishedAt })));
}

/** A rest of 1:30 that just started, without any message. Skips it at the end. */
async function expectWorkingRest() {
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await press('+15 s');
  expect(screen.getByText('1:43')).toBeOnTheScreen();
  expect(listScheduledAlerts()).toEqual([]);
  expect(screen.queryByText(/^No se pudo/)).not.toBeOnTheScreen();
  await press('Saltar descanso');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
}

function expectOnlySound(alert: { body: string; secondsLeft: number }) {
  expect(listScheduledAlerts()).toEqual([expect.objectContaining(alert)]);
}

/** The panel repeats the label of the button that opened it, and is the last one on the screen. */
async function confirm(name: string) {
  await fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
  await wait(1);
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await wait(1);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}
