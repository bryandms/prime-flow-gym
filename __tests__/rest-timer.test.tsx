import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import {
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { returnToVersionWithoutRest } from '../test-support/previous-versions';
import { readWorkoutSets } from '../test-support/read-workout-sets';
import { startSignedIn } from '../test-support/secure-store';
import {
  serverPlannedSets,
  serverRoutineExercises,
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
});

it('keeps the rest time of an exercise, also after reopening the app', async () => {
  await openNewRoutine();
  await openNewExercise('Press de banca');
  expect(shownRest()).toBe('Sin descanso');
  await press('Más descanso');
  await press('Más descanso');
  await press('Listo');
  await openExercise('Press de banca');
  expect(shownRest()).toBe('1:45');

  await reopenEditor();
  await openExercise('Press de banca');
  expect(shownRest()).toBe('1:45');
  await press('Menos descanso');
  await press('Listo');
  await reopenEditor();
  await openExercise('Press de banca');
  expect(shownRest()).toBe('1:30');
});

it('changes the rest time in steps of 15 seconds within its limits', async () => {
  await openNewRoutine();
  await openNewExercise('Press de banca');
  await press('Menos descanso');
  expect(shownRest()).toBe('Sin descanso');

  await press('Más descanso');
  expect(shownRest()).toBe('1:30');
  await press('Menos descanso');
  expect(shownRest()).toBe('1:15');
  await pressTimes('Menos descanso', 4);
  expect(shownRest()).toBe('0:15');
  await press('Menos descanso');
  expect(shownRest()).toBe('Sin descanso');

  await press('Más descanso');
  await pressTimes('Más descanso', 34);
  expect(shownRest()).toBe('10:00');
  await press('Más descanso');
  expect(shownRest()).toBe('10:00');
  await press('Listo');
  await openExercise('Press de banca');
  expect(shownRest()).toBe('10:00');
});

it('keeps the rest time chosen on the screen when a download arrives', async () => {
  await openNewRoutine();
  await openNewExercise('Press de banca');
  await press('Más descanso');
  await press('Listo');
  await openExercise('Press de banca');
  await press('Más descanso');
  expect(shownRest()).toBe('1:45');

  Object.assign(serverPlannedSets[0], { reps: 8, updated_at: nextMinute() });
  await returnToApp();

  await waitFor(() =>
    expect(screen.getByLabelText('Repeticiones, serie 1')).toHaveProp('value', '8'),
  );
  expect(shownRest()).toBe('1:45');
  await press('Listo');
  await openExercise('Press de banca');
  expect(shownRest()).toBe('1:45');
});

it('shows the rest time changed on another device', async () => {
  await openNewRoutine();
  await openNewExercise('Press de banca');
  await press('Más descanso');
  await press('Listo');
  expect(serverRoutineExercises).toEqual([expect.objectContaining({ rest_seconds: 90 })]);
  await openExercise('Press de banca');

  Object.assign(serverRoutineExercises[0], { rest_seconds: 180, updated_at: nextMinute() });
  await returnToApp();
  await waitFor(() => expect(shownRest()).toBe('3:00'));

  await press('Menos descanso');
  await press('Listo');
  await waitFor(() => expect(serverRoutineExercises[0]).toMatchObject({ rest_seconds: 165 }));

  // The previous version downloaded the change without its rest time, and would not do it again.
  Object.assign(serverRoutineExercises[0], { rest_seconds: 60 });
  await returnToApp();
  await screen.unmount();
  returnToVersionWithoutRest();
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor();
  await openExercise('Press de banca');
  await waitFor(() => expect(shownRest()).toBe('1:00'));
});

it('starts the rest when a set is completed', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();

  await press('Completar serie 1');

  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, 12 reps, Hecha', 'Serie 2, 12 reps, Pendiente']);
  expect(screen.queryByRole('button', { name: 'Completar serie 2' })).not.toBeOnTheScreen();
  await wait(10);
  expect(screen.getByText('1:19')).toBeOnTheScreen();
});

it('does not change the rest of a workout already started', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await press('Volver');
  await openEditor();
  await openExercise('Press de banca');
  await press('Más descanso');
  await press('Listo');
  await openExercise('Press de banca');
  expect(shownRest()).toBe('1:45');
  await press('Volver');
  await press('Volver');

  await press('Continuar entrenamiento');
  await openExercise('Press de banca');
  await press('Completar serie 1');

  expect(screen.getByText('1:29')).toBeOnTheScreen();
});

it('skips the rest', async () => {
  const labels = ['Serie 1, 12 reps, Hecha', 'Serie 2, 12 reps, Ahora'];
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  await tap('Completar serie 1');
  // The second press of a double press falls on what takes the place of the button.
  await tap('Saltar descanso');
  await wait(1);
  expect(screen.getByText('1:29')).toBeOnTheScreen();

  await tap('Saltar descanso');
  await tap('Completar serie 2');
  await wait(1);

  expect(setLabels()).toEqual(labels);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Completar serie 2' })).toBeOnTheScreen();
  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(labels);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
});

it('ignores the second press of a double press on the next set when skipping the rest', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 3 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');

  await tap('Saltar descanso');
  await tap('Más reps');
  await tap('Más kg');
  expect(repsInput()).toHaveProp('value', '12');
  expect(weightInput()).toHaveProp('value', '');
  await tap('Menos reps');
  expect(repsInput()).toHaveProp('value', '12');
  await chooseSet(3);
  expect(setLabels()[1]).toBe('Serie 2, 12 reps, Ahora');
  // Writing is never a second press.
  await fireEvent.changeText(repsInput(), '10');
  expect(repsInput()).toHaveProp('value', '10');

  await wait(1);
  await tap('Más reps');
  await tap('Más reps');
  await tap('Más reps');
  expect(repsInput()).toHaveProp('value', '13');
  await chooseSet(3);
  expect(setLabels()[2]).toBe('Serie 3, 12 reps, Ahora');
});

it('ignores the second press of a double press when skipping the rest in the list', async () => {
  const exerciseLabel = 'Press de banca, 1 de 2 series, En curso';
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await press('Volver');

  await tap('Saltar descanso');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  // The list takes the place of the rest, so the second press can fall on any of these.
  await tap('Descartar entrenamiento');
  await tap('Finalizar entrenamiento');
  await tap(exerciseLabel);
  await wait(1);

  expect(screen.queryByText('¿Descartar este entrenamiento?')).not.toBeOnTheScreen();
  expect(screen.queryByText('¿Finalizar con ejercicios pendientes?')).not.toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Elige un ejercicio' })).toBeOnTheScreen();

  await press('Descartar entrenamiento');
  expect(screen.getByText('¿Descartar este entrenamiento?')).toBeOnTheScreen();
  await press('Seguir entrenando');
  await press('Finalizar entrenamiento');
  expect(screen.getByText('¿Finalizar con ejercicios pendientes?')).toBeOnTheScreen();
  await press('Seguir entrenando');
  await press(exerciseLabel);
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
});

it('keeps the rest when choosing another set or exercise', async () => {
  await openWorkout([
    { name: 'Press de banca', rest: '1:30', setCount: 3 },
    { name: 'Aperturas', setCount: 1 },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expect(screen.getByText('1:29')).toBeOnTheScreen();

  await chooseSet(3);
  expect(setLabels()[2]).toBe('Serie 3, 12 reps, Ahora');
  expect(screen.getByRole('button', { name: 'Completar serie 3' })).toBeOnTheScreen();
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await wait(9);
  expect(screen.getByText('1:20')).toBeOnTheScreen();

  await press('Volver');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getAllByText('Press de banca')).toHaveLength(2);
  expect(screen.getByText('1:19')).toBeOnTheScreen();

  await openExercise('Aperturas');
  expect(screen.getByRole('button', { name: 'Completar serie 1' })).toBeOnTheScreen();
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('Press de banca')).toBeOnTheScreen();
  expect(screen.getByText('1:19')).toBeOnTheScreen();

  await press('Volver');
  await openExercise('Press de banca');
  expect(screen.getByText('1:18')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Completar serie/ })).not.toBeOnTheScreen();

  await press('Volver');
  await press('Saltar descanso');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  expect(screen.getAllByText('Press de banca')).toHaveLength(1);
});

it('does not start a rest without rest time, after a correction or after the last set of the workout', async () => {
  await openWorkout([
    { name: 'Press de banca', rest: '1:30', setCount: 1 },
    { name: 'Aperturas', setCount: 1 },
    { name: 'Fondos', rest: '1:30', setCount: 1 },
  ]);
  await openExercise('Aperturas');
  await press('Completar serie 1');
  expect(screen.getByRole('button', { name: 'Elegir otro ejercicio' })).toBeOnTheScreen();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  await press('Volver');

  // The last set of an exercise, with others pending in the workout.
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await chooseSet(1);
  await press('Guardar corrección');
  expect(screen.getByText('1:28')).toBeOnTheScreen();
  await press('Saltar descanso');
  await chooseSet(1);
  await press('Guardar corrección');
  expect(screen.getByRole('button', { name: 'Elegir otro ejercicio' })).toBeOnTheScreen();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  await press('Volver');

  await openExercise('Fondos');
  await press('Completar serie 1');
  expect(screen.getByRole('button', { name: 'Elegir otro ejercicio' })).toBeOnTheScreen();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
});

it('replaces the rest when another set is completed', async () => {
  await openWorkout([
    { name: 'Press de banca', rest: '1:30', setCount: 3 },
    { name: 'Fondos', rest: '0:15', setCount: 1 },
    { name: 'Aperturas', setCount: 1 },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await wait(20);
  await chooseSet(2);
  await press('Completar serie 2');
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await press('Volver');

  await openExercise('Fondos');
  await press('Completar serie 1');
  expect(screen.getByText('0:14')).toBeOnTheScreen();
  await press('Volver');
  expect(screen.getAllByText('Fondos')).toHaveLength(2);
  expect(screen.getAllByText('Press de banca')).toHaveLength(1);

  // Without rest time, the previous rest ends.
  await openExercise('Aperturas');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  await press('Completar serie 1');
  expect(screen.getByRole('button', { name: 'Elegir otro ejercicio' })).toBeOnTheScreen();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  await press('Volver');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();

  // The last set of the workout ends it too.
  await openExercise('Press de banca');
  await press('Agregar serie');
  await press('Completar serie 4');
  await chooseSet(3);
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  await press('Completar serie 3');
  expect(screen.getByRole('button', { name: 'Elegir otro ejercicio' })).toBeOnTheScreen();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
});

it('does not start a rest for the pending sets of a previous workout', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  await press('Volver');
  await press('Finalizar entrenamiento');
  // The panel repeats the label of the button that opened it, and is the last one on the screen.
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finalizar entrenamiento' }).at(-1)!);
  await press('Listo');

  await press('Iniciar Rutina A');
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  await press('Saltar descanso');
  await press('Completar serie 2');

  expect(setLabels()).toEqual(['Serie 1, 12 reps, Hecha', 'Serie 2, 12 reps, Hecha']);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
});

it('hides the rest when the workout was finished on another device', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expect(screen.getByText('Descanso')).toBeOnTheScreen();

  finishElsewhere();
  await returnToApp();

  await waitFor(() =>
    expect(setLabels()).toEqual(['Serie 1, 9 reps, Hecha', 'Serie 2, 9 reps, Hecha']),
  );
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  await press('Volver');
  expect(
    screen.getByRole('button', { name: 'Press de banca, 2 de 2 series, Hecho' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
});

it('ends the rest when removing the last pending set of the workout', async () => {
  await openWorkout([
    { name: 'Press de banca', rest: '1:30', setCount: 1 },
    { name: 'Fondos', rest: '1:30', setCount: 1 },
  ]);
  await openExercise('Press de banca');
  await press('Agregar serie');
  await chooseSet(1);
  await press('Completar serie 1');
  await chooseSet(2);
  await press('Quitar serie');
  // The other exercise still has a pending set.
  expect(setLabels()).toEqual(['Serie 1, 12 reps, Hecha']);
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('1:28')).toBeOnTheScreen();

  await press('Agregar serie');
  await press('Volver');
  await openExercise('Fondos');
  await press('Completar serie 1');
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await press('Volver');
  await openExercise('Press de banca');
  await chooseSet(2);
  await press('Quitar serie');

  expect(setLabels()).toEqual(['Serie 1, 12 reps, Hecha']);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Elegir otro ejercicio' })).toBeOnTheScreen();
});

it('adds, removes and restarts the time without changing the routine', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expect(screen.getByText('1:29')).toBeOnTheScreen();

  await tap('+15 s');
  await tap('+15 s');
  await wait(1);
  expect(screen.getByText('1:58')).toBeOnTheScreen();
  await press('−15 s');
  expect(screen.getByText('1:42')).toBeOnTheScreen();
  await press('Reiniciar');
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await press('+15 s');
  await press('Volver');
  expect(screen.getByText('1:42')).toBeOnTheScreen();

  await press('Volver');
  await openEditor();
  await openExercise('Press de banca');
  expect(shownRest()).toBe('1:30');
});

it('shows that the rest ended until the user continues', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '0:15', setCount: 3 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await wait(13);
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('0:01')).toBeOnTheScreen();
  await wait(1);
  expectEndedRest();
  await wait(60);
  expectEndedRest();

  // The added time counts from now, not from when the rest ended.
  await press('+15 s');
  expect(screen.getByText('0:14')).toBeOnTheScreen();
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  await press('−15 s');
  expectEndedRest();
  await press('+15 s');
  expect(screen.getByText('0:14')).toBeOnTheScreen();
  await press('−15 s');

  await chooseSet(3);
  expectEndedRest();
  expect(screen.getByRole('button', { name: 'Completar serie 3' })).toBeOnTheScreen();
  await press('Volver');
  expectEndedRest();
  await openExercise('Press de banca');
  await press('Continuar');
  expect(screen.queryByText('Descanso terminado')).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Completar serie 2' })).toBeOnTheScreen();
});

it('keeps the right time in the background and after reopening the app', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 2 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  expect(screen.getByText('1:29')).toBeOnTheScreen();

  // The timers of the app stop in the background, but the clock does not.
  jest.setSystemTime(Date.now() + 30_000);
  await returnToApp();
  expect(screen.getByText('0:58')).toBeOnTheScreen();

  await screen.unmount();
  jest.setSystemTime(Date.now() + 20_000);
  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');
  expect(screen.getByText('0:37')).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(screen.getByText('0:37')).toBeOnTheScreen();

  await screen.unmount();
  jest.setSystemTime(Date.now() + 60_000);
  await reopenWorkout();
  expectEndedRest();
  await openExercise('Press de banca');
  expectEndedRest();
});

it('keeps the set completed when its rest cannot be saved or changed', async () => {
  const restError = 'No se pudo cambiar el descanso. Inténtalo de nuevo.';
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 3 }]);
  await openExercise('Press de banca');
  rejectRestChanges();

  await press('Completar serie 1');
  expect(screen.getByText(restError)).toBeOnTheScreen();
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps, Hecha',
    'Serie 2, 12 reps, Ahora',
    'Serie 3, 12 reps, Pendiente',
  ]);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  expect(
    screen.queryByText('No se pudo guardar la serie. Inténtalo de nuevo.'),
  ).not.toBeOnTheScreen();

  acceptRestChanges();
  await press('Completar serie 2');
  expect(screen.queryByText(restError)).not.toBeOnTheScreen();
  expect(screen.getByText('1:29')).toBeOnTheScreen();

  rejectRestChanges();
  await press('+15 s');
  expect(screen.getByText(restError)).toBeOnTheScreen();
  expect(screen.getByText('1:28')).toBeOnTheScreen();
  acceptRestChanges();
  await press('+15 s');
  expect(screen.queryByText(restError)).not.toBeOnTheScreen();
  expect(screen.getByText('1:42')).toBeOnTheScreen();

  await press('Volver');
  rejectRestChanges();
  await press('Saltar descanso');
  expect(screen.getByText(restError)).toBeOnTheScreen();
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  acceptRestChanges();
  await press('Saltar descanso');
  expect(screen.queryByText(restError)).not.toBeOnTheScreen();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Press de banca, 2 de 3 series, En curso' }),
  ).toBeOnTheScreen();
});

it('keeps routines and a workout in progress when updating from the previous version', async () => {
  await openWorkout([{ name: 'Press de banca', rest: '1:30', setCount: 3 }]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await screen.unmount();
  returnToVersionWithoutRest();
  // The previous version did not upload the rest time either.
  Object.assign(serverRoutineExercises[0], { rest_seconds: null });

  await reopenWorkout();
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  await openExercise('Press de banca');
  await press('Completar serie 2');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps, Hecha',
    'Serie 2, 12 reps, Hecha',
    'Serie 3, 12 reps, Ahora',
  ]);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  await press('Volver');
  await press('Volver');

  await openEditor();
  await openExercise('Press de banca');
  expect(screen.getByLabelText('Repeticiones, serie 3')).toHaveProp('value', '12');
  expect(shownRest()).toBe('Sin descanso');
  await press('Más descanso');
  await press('Listo');
  await openExercise('Press de banca');
  expect(shownRest()).toBe('1:30');
});

type ExerciseValues = { name: string; rest?: '0:15' | '1:30'; setCount: number };

/** Creates the routine, starts it and leaves the list of exercises open. Each set has 12 reps. */
async function openWorkout(exercises: ExerciseValues[]) {
  await openNewRoutine();
  for (const { name, rest, setCount } of exercises) {
    await openNewExercise(name);
    for (let count = 1; count < setCount; count++) await press('Agregar serie');
    if (rest) await press('Más descanso');
    if (rest === '0:15') await pressTimes('Menos descanso', 5);
    await press('Listo');
  }
  await press('Volver');
  await press('Iniciar Rutina A');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** Leaves the editor of the routine open. */
async function openNewRoutine() {
  await renderRouter('./app', { initialUrl: '/' });
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await press('Guardar rutina');
  await openEditor();
}

async function openEditor() {
  await press('Editar Rutina A');
  await screen.findByDisplayValue('Rutina A');
}

async function reopenEditor() {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor();
}

async function reopenWorkout() {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** Leaves its sets open, with one of 12 reps. */
async function openNewExercise(name: string) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await press('Continuar');
  await screen.findByRole('header', { name });
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '12');
}

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

async function chooseSet(position: number) {
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^Serie ${position}, `) }));
}

/** This device was restored: another one finished its open workout, with every set done. */
function finishElsewhere() {
  const [workout] = readFromDatabase('SELECT * FROM workouts') as typeof serverWorkouts;
  serverWorkouts.push({ ...workout, finished_at: new Date().toISOString() });
  serverWorkoutExercises.push(
    ...(readFromDatabase('SELECT * FROM workout_exercises') as typeof serverWorkoutExercises),
  );
  const sets = readWorkoutSets();
  const result = { reps: 9, completed_at: new Date().toISOString() };
  serverWorkoutSets.push(...sets.map((set) => ({ ...set, ...result })));
}

function repsInput() {
  return screen.getByLabelText('Repeticiones, toca para escribir');
}

function weightInput() {
  return screen.getByLabelText('Peso en kg, toca para escribir');
}

function expectEndedRest() {
  expect(screen.getByText('Descanso terminado')).toBeOnTheScreen();
  expect(screen.getByText('0:00')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Continuar' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Saltar descanso' })).not.toBeOnTheScreen();
}

function rejectRestChanges() {
  runOnDatabase(`
    CREATE TRIGGER reject_rest BEFORE UPDATE OF rest_ends_at ON workouts
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);
}

function acceptRestChanges() {
  runOnDatabase('DROP TRIGGER reject_rest');
}

/** The rest time of the open exercise of the routine. */
function shownRest() {
  return screen.getByText(/^(\d+:\d{2}|Sin descanso)$/).props.children;
}

/** Without waiting for the time when the buttons ignore presses. */
async function tap(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

async function pressTimes(name: string, times: number) {
  for (let presses = 0; presses < times; presses++) await press(name);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}

/** The position, values and status of each set of the open workout, from top to bottom. */
function setLabels() {
  return screen.getAllByLabelText(/^Serie \d+, /).map((set) => set.props.accessibilityLabel);
}

/** Lets the sync that starts when returning end. */
async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

/** The date of a change made elsewhere after everything on this device. */
function nextMinute() {
  return new Date(Date.now() + 60_000).toISOString();
}
