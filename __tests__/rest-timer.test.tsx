import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { returnToVersionWithoutRest } from '../test-support/previous-versions';
import { startSignedIn } from '../test-support/secure-store';
import {
  serverPlannedSets,
  serverRoutineExercises,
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
  for (let presses = 0; presses < 4; presses++) await press('Menos descanso');
  expect(shownRest()).toBe('0:15');
  await press('Menos descanso');
  expect(shownRest()).toBe('Sin descanso');

  await press('Más descanso');
  for (let presses = 0; presses < 34; presses++) await press('Más descanso');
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

/** Leaves its sets open, with one of 12 reps. */
async function openNewExercise(name: string) {
  await press('Agregar ejercicio');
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

/** The rest time of the open exercise of the routine. */
function shownRest() {
  return screen.getByText(/^(\d+:\d{2}|Sin descanso)$/).props.children;
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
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
