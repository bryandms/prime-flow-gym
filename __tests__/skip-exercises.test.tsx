import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import {
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { listScheduledAlerts, startWithNotifications } from '../test-support/notifications';
import { returnToVersionWithoutIncidents } from '../test-support/previous-versions';
import { readWorkoutSets } from '../test-support/read-workout-sets';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import {
  account,
  loseConnection,
  serverWorkoutExercises,
  serverWorkoutIncidents,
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

it('skips an exercise with a reason and notes, also after reopening the app', async () => {
  await openWorkout([
    { name: 'Press de banca', setCount: 2 },
    { name: 'Fondos', setCount: 1 },
  ]);
  await goOffline();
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

it('does not skip with notes of more than 500 characters', async () => {
  const errorMessage = 'Escribe 500 caracteres como máximo.';
  const longestNotes = 'a'.repeat(500);
  await openWorkout([{ name: 'Press de banca', setCount: 1 }]);
  await openExercise('Press de banca');
  await press('Omitir');
  await chooseReason('Equipo ocupado');
  await fireEvent.changeText(notesInput(), `${longestNotes}a`);
  await press('Omitir ejercicio');
  expect(screen.getByText(errorMessage)).toBeOnTheScreen();
  expect(readFromDatabase('SELECT * FROM workout_incidents')).toEqual([]);

  await fireEvent.changeText(notesInput(), longestNotes);
  expect(screen.queryByText(errorMessage)).not.toBeOnTheScreen();
  await press('Omitir ejercicio');
  expect(exerciseLabels()).toEqual(['Press de banca, 1 serie, Omitido']);
  expect(readFromDatabase('SELECT notes FROM workout_incidents')).toEqual([
    { notes: longestNotes },
  ]);
});

it('keeps the exercise pending when cancelling or when saving fails', async () => {
  const errorMessage = 'No se pudo omitir el ejercicio. Inténtalo de nuevo.';
  await openWorkout([{ name: 'Press de banca', setCount: 1 }]);
  await openExercise('Press de banca');
  await press('Omitir');
  await chooseReason('Equipo ocupado');
  await press('Cancelar');
  expect(screen.queryByRole('header', { name: 'Omitir Press de banca' })).not.toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, 12 reps × 20 kg, Ahora']);

  await press('Omitir');
  expect(reasonOptions().map(([, isChosen]) => isChosen)).toEqual([false, false, false, false]);
  await chooseReason('Otro motivo');
  await fireEvent.changeText(notesInput(), 'Me dolía el hombro');
  const allowIncidents = rejectIncidents('INSERT');
  await press('Omitir ejercicio');
  expect(screen.getByText(errorMessage)).toBeOnTheScreen();
  expect(reasonOptions()[3]).toEqual(['Otro motivo', true]);
  expect(notesInput()).toHaveDisplayValue('Me dolía el hombro');
  await press('Cancelar');
  await press('Volver');
  expect(exerciseLabels()).toEqual(['Press de banca, 1 serie, Pendiente']);

  allowIncidents();
  await openExercise('Press de banca');
  await skipOpenExercise('Otro motivo');
  expect(exerciseLabels()).toEqual(['Press de banca, 1 serie, Omitido']);
});

it('keeps the sets already done when skipping', async () => {
  await openWorkout([{ name: 'Press de banca', setCount: 3 }]);
  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(), '11');
  await press('Completar serie 1');
  await skipOpenExercise('Equipo ocupado');
  expect(exerciseLabels()).toEqual(['Press de banca, 1 de 3 series, Omitido']);

  await reopenWorkout();
  await openExercise('Press de banca');
  const labels = [
    'Serie 1, 11 reps × 20 kg, Hecha',
    'Serie 2, 12 reps × 20 kg, Sin hacer',
    'Serie 3, 12 reps × 20 kg, Sin hacer',
  ];
  expect(setLabels()).toEqual(labels);
  expect(screen.getByText('0 de 1 ejercicios completados')).toBeOnTheScreen();
  for (const label of labels) {
    expect(screen.getByRole('button', { name: label })).toBeDisabled();
  }
});

it('resumes a skipped exercise', async () => {
  const errorMessage = 'No se pudo retomar el ejercicio. Inténtalo de nuevo.';
  await openWorkout([{ name: 'Press de banca', setCount: 2 }]);
  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(), '11');
  await press('Completar serie 1');
  await skipOpenExercise('Equipo ocupado', 'Mucha gente');
  await openExercise('Press de banca');
  const allowIncidents = rejectIncidents('DELETE');
  await press('Retomar ejercicio');
  expect(screen.getByText(errorMessage)).toBeOnTheScreen();
  expect(screen.getByText('Omitido: equipo ocupado')).toBeOnTheScreen();
  allowIncidents();

  await press('Retomar ejercicio');
  expect(screen.queryByText(errorMessage)).not.toBeOnTheScreen();
  expect(screen.queryByText('Omitido: equipo ocupado')).not.toBeOnTheScreen();
  expect(screen.queryByText('Mucha gente')).not.toBeOnTheScreen();
  expect(setLabels()).toEqual([
    'Serie 1, 11 reps × 20 kg, Hecha',
    'Serie 2, 12 reps × 20 kg, Ahora',
  ]);
  await press('Volver');
  expect(exerciseLabels()).toEqual(['Press de banca, 1 de 2 series, En curso']);

  await reopenWorkout();
  await openExercise('Press de banca');
  await press('Omitir');
  expect(notesInput()).toHaveDisplayValue('');
  await press('Cancelar');
  await press('Completar serie 2');
  await press('Volver');
  expect(exerciseLabels()).toEqual(['Press de banca, 2 de 2 series, Hecho']);
});

it('does not offer to skip a done exercise', async () => {
  await openWorkout([{ name: 'Press de banca', setCount: 1 }]);
  await openExercise('Press de banca');
  expect(screen.getByRole('button', { name: 'Omitir' })).toBeOnTheScreen();
  await press('Completar serie 1');
  expect(screen.queryByRole('button', { name: 'Omitir' })).not.toBeOnTheScreen();
  await press('Agregar serie');
  expect(screen.getByRole('button', { name: 'Omitir' })).toBeOnTheScreen();
});

it('finishes without asking when the rest of the exercises are skipped', async () => {
  await openWorkout([
    { name: 'Press de banca', setCount: 1 },
    { name: 'Fondos', setCount: 2 },
    { name: 'Aperturas', setCount: 1 },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await press('Volver');
  await openExercise('Fondos');
  await press('Completar serie 1');
  await skipOpenExercise('Ejercicio no realizado');
  await openExercise('Aperturas');
  await skipOpenExercise('Ejercicio no realizado');

  await press('Finalizar entrenamiento');
  expect(screen.getByRole('header', { name: 'Rutina A terminada' })).toBeOnTheScreen();
});

it('ends the rest and its sound when no pending sets are left', async () => {
  await openWorkout([
    { name: 'Press de banca', setCount: 2, rest: '1:30' },
    { name: 'Fondos', setCount: 1 },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await press('Volver');
  await openExercise('Fondos');
  await skipOpenExercise('Equipo ocupado');
  // The other exercise still has a pending set.
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(scheduledSounds()).toEqual(['Descanso terminado']);

  await openExercise('Press de banca');
  await skipOpenExercise('Equipo ocupado');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  expect(scheduledSounds()).toEqual([]);

  // After its last set there is nothing to rest for, because the other one is still skipped.
  await openExercise('Press de banca');
  await press('Retomar ejercicio');
  await press('Completar serie 2');
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  expect(scheduledSounds()).toEqual([]);
});

it('schedules the rest after the stopwatch only while another set is pending', async () => {
  await openWorkout([
    { name: 'Plancha', type: 'Tiempo', setCount: 1, rest: '1:30' },
    { name: 'Fondos', setCount: 1 },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  expect(screen.queryByRole('button', { name: 'Omitir' })).not.toBeOnTheScreen();
  expect(scheduledSounds()).toEqual(['Serie terminada', 'Descanso terminado']);
  await press('Volver');

  await openExercise('Fondos');
  await skipOpenExercise('Equipo ocupado');
  expect(scheduledSounds()).toEqual(['Serie terminada']);
  await openExercise('Fondos');
  await press('Retomar ejercicio');
  expect(scheduledSounds()).toEqual(['Serie terminada', 'Descanso terminado']);
});

it('shows skipped exercises in the summary and the history', async () => {
  await openWorkout([
    { name: 'Press de banca', setCount: 4 },
    { name: 'Fondos', setCount: 1 },
    { name: 'Aperturas', setCount: 1 },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await skipOpenExercise('Máquina fuera de servicio', 'Vuelve el lunes');
  await finishWithPendingExercises();
  expect(resultLabels()).toEqual([
    '0 ejercicios completados',
    '1 ejercicio omitido',
    '2 ejercicios sin completar',
    '1 serie realizada',
  ]);
  await press('Listo');

  await startWorkout();
  await openExercise('Press de banca');
  await skipOpenExercise('Equipo ocupado', 'Mucha gente');
  await openExercise('Fondos');
  await skipOpenExercise('Otro motivo');
  await openExercise('Aperturas');
  await press('Completar serie 1');
  await press('Volver');
  await press('Finalizar entrenamiento');
  expect(resultLabels()).toEqual([
    '1 ejercicio completado',
    '2 ejercicios omitidos',
    '1 serie realizada',
  ]);
  await press('Listo');

  await press('Historial');
  const [lastWorkout, firstWorkout] = screen.getAllByRole('button', { name: /^Rutina A, / });
  expect(lastWorkout).toHaveAccessibleName(/, 1 serie, 2 ejercicios omitidos$/);
  expect(firstWorkout).toHaveAccessibleName(
    /, 1 serie, 1 ejercicio omitido, 2 ejercicios sin completar$/,
  );
  await openPastWorkout(0);
  expect(exerciseResults()).toEqual([
    ['Press de banca', 'Omitido: equipo ocupado', 'Mucha gente'],
    ['Fondos', 'Omitido: otro motivo'],
    ['Aperturas', '12 × 20 kg'],
  ]);
  await press('Volver');

  await openPastWorkout(1);
  const incident = ['Omitido: máquina fuera de servicio', 'Vuelve el lunes'];
  expect(exerciseResults()).toEqual([
    ['Press de banca', '12 × 20 kg, 3 series sin hacer', ...incident],
    ['Fondos', 'Sin hacer'],
    ['Aperturas', 'Sin hacer'],
  ]);
  await press('Corregir Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 2'), '10');
  await press('Listo');
  expect(exerciseResults()[0]).toEqual([
    'Press de banca',
    '12 × 20 kg, 10 reps, 2 series sin hacer',
    ...incident,
  ]);
});

it('backs up and recovers skipped exercises', async () => {
  await openWorkout([
    { name: 'Press de banca', setCount: 2 },
    { name: 'Fondos', setCount: 1 },
  ]);
  const recoverConnection = await goOffline();
  await openExercise('Fondos');
  await skipOpenExercise('Otro motivo', 'De otro entrenamiento');
  await press('Descartar entrenamiento');
  await confirm('Descartar entrenamiento');
  await startWorkout();
  expect(exerciseLabels()).toEqual([
    'Press de banca, 2 series, Pendiente',
    'Fondos, 1 serie, Pendiente',
  ]);

  await openExercise('Press de banca');
  await press('Completar serie 1');
  await skipOpenExercise('Máquina fuera de servicio', 'Vuelve el lunes');
  await openExercise('Fondos');
  await skipOpenExercise('Ejercicio no realizado');
  await press('Finalizar entrenamiento');
  await press('Listo');
  expect(serverWorkoutIncidents).toEqual([]);

  await recoverConnection();
  await waitFor(() => expect(serverWorkoutIncidents).toHaveLength(2));
  const [benchPress, dips] = serverWorkoutExercises;
  expect(serverWorkoutIncidents).toEqual([
    expect.objectContaining({
      id: benchPress.id,
      workout_exercise_id: benchPress.id,
      reason: 'out_of_service',
      notes: 'Vuelve el lunes',
    }),
    expect.objectContaining({ workout_exercise_id: dips.id, reason: 'not_done', notes: null }),
  ]);

  await signInOnAnotherDevice();
  await press('Historial');
  expect(await screen.findByRole('button', { name: /^Rutina A, / })).toHaveAccessibleName(
    /, 1 serie, 2 ejercicios omitidos$/,
  );
  await openPastWorkout(0);
  expect(exerciseResults()).toEqual([
    [
      'Press de banca',
      '12 × 20 kg, 1 serie sin hacer',
      'Omitido: máquina fuera de servicio',
      'Vuelve el lunes',
    ],
    ['Fondos', 'Omitido: ejercicio no realizado'],
  ]);
});

it('takes the skipped exercises of the server on a restored device', async () => {
  await openWorkout([
    { name: 'Press de banca', setCount: 1 },
    { name: 'Fondos', setCount: 1 },
  ]);
  await openExercise('Press de banca');
  await skipOpenExercise('Equipo ocupado', 'Mucha gente');
  await openExercise('Fondos');
  await skipOpenExercise('Equipo ocupado');

  // Another device finished the same workout: the first one skipped for other reason, the second one
  // done.
  finishElsewhere();
  const [benchPress] = serverWorkoutExercises;
  serverWorkoutIncidents.push({
    id: benchPress.id,
    workout_exercise_id: benchPress.id,
    reason: 'not_done',
    notes: null,
    created_at: benchPress.created_at,
    updated_at: benchPress.updated_at,
  });
  const recoverConnection = await goOffline();
  await press('Finalizar entrenamiento');
  await press('Listo');
  await recoverConnection();
  await wait(1);

  await press('Historial');
  await openPastWorkout(0);
  expect(exerciseResults()).toEqual([
    ['Press de banca', '9 × 20 kg', 'Omitido: ejercicio no realizado'],
    ['Fondos', '9 × 20 kg'],
  ]);
  expect(serverWorkoutIncidents).toHaveLength(1);
  // Nothing is left to upload.
  expect(readFromDatabase('SELECT * FROM outbox')).toEqual([]);
});

it('keeps workouts and pending changes when updating from the previous version', async () => {
  await openWorkout([
    { name: 'Press de banca', setCount: 2 },
    { name: 'Fondos', setCount: 1 },
  ]);
  await openExercise('Press de banca');
  await skipOpenExercise('Equipo ocupado', 'Mucha gente');
  await finishWithPendingExercises();
  await press('Listo');
  // Downloads its own changes, so the next download does not bring them again.
  await act(async () => leaveAndReturnToApp());
  await wait(1);
  const recoverConnection = await goOffline();
  await startWorkout();
  await openExercise('Fondos');
  await press('Completar serie 1');
  await press('Volver');
  await finishWithPendingExercises();
  await press('Listo');
  await startWorkout();
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await screen.unmount();
  returnToVersionWithoutIncidents();

  await reopenWorkout();
  expect(exerciseLabels()).toEqual([
    'Press de banca, 1 de 2 series, En curso',
    'Fondos, 1 serie, Pendiente',
  ]);
  await openExercise('Press de banca');
  await skipOpenExercise('Otro motivo');
  expect(serverWorkouts).toHaveLength(1);
  await recoverConnection();
  await waitFor(() => expect(serverWorkouts).toHaveLength(2));
  expect(exerciseLabels()[0]).toBe('Press de banca, 1 de 2 series, Omitido');

  await finishWithPendingExercises();
  await press('Listo');
  await waitFor(() => expect(serverWorkouts).toHaveLength(3));
  expect(serverWorkoutIncidents.map(({ reason }) => reason)).toEqual(['equipment_busy', 'other']);
  await press('Historial');
  await openPastWorkout(1);
  expect(exerciseResults()).toEqual([
    ['Press de banca', 'Sin hacer'],
    ['Fondos', '12 × 20 kg'],
  ]);
  await press('Volver');
  // The previous version downloaded this workout without its incident.
  await openPastWorkout(2);
  expect(exerciseResults()).toEqual([
    ['Press de banca', 'Omitido: equipo ocupado', 'Mucha gente'],
    ['Fondos', 'Sin hacer'],
  ]);
});

type ExerciseValues = {
  name: string;
  type?: 'Repeticiones' | 'Tiempo';
  setCount: number;
  rest?: '1:30';
};

/** Creates the routine, starts it and leaves the list of exercises open. Each set is 12 × 20 kg, or 1:00 × 20 kg. */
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

async function addExercise({ name, type = 'Repeticiones', setCount, rest }: ExerciseValues) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('radio', { name: type }));
  await press('Continuar');
  await screen.findByRole('header', { name });
  await fireEvent.changeText(
    screen.getByLabelText(`${type}, serie 1`),
    type === 'Tiempo' ? '100' : '12',
  );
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

/** From the list of exercises. Leaves the summary open. */
async function finishWithPendingExercises() {
  await press('Finalizar entrenamiento');
  await confirm('Finalizar entrenamiento');
  await screen.findByRole('header', { name: 'Rutina A terminada' });
}

/** The panel repeats the label of the button that opened it, and is the last one on the screen. */
async function confirm(name: string) {
  await fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
  await wait(1);
}

/** From the history, where 0 is the last workout. */
async function openPastWorkout(index: number) {
  await fireEvent.press(screen.getAllByRole('button', { name: /^Rutina A, / })[index]);
  await screen.findByRole('header', { name: 'Rutina A' });
}

/** This device was restored: another one finished its open workout, with every set done. */
function finishElsewhere() {
  const [workout] = readFromDatabase('SELECT * FROM workouts') as typeof serverWorkouts;
  const finishedAt = new Date().toISOString();
  serverWorkouts.push({ ...workout, finished_at: finishedAt });
  serverWorkoutExercises.push(
    ...(readFromDatabase(
      'SELECT * FROM workout_exercises ORDER BY position',
    ) as typeof serverWorkoutExercises),
  );
  const result = { reps: 9, weight: 20, completed_at: finishedAt };
  serverWorkoutSets.push(...readWorkoutSets().map((set) => ({ ...set, ...result })));
}

/** Returns how to recover the connection. */
async function goOffline() {
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());

  return async () => {
    recoverRequests();
    await act(async () => reconnectNetwork());
  };
}

async function signInOnAnotherDevice() {
  await screen.unmount();
  startWithEmptyDatabase();
  startSignedOut();
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await press('Entrar');
}

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

/** Returns to the list of exercises. */
async function skipOpenExercise(reason: string, notes = '') {
  await press('Omitir');
  await chooseReason(reason);
  await fireEvent.changeText(notesInput(), notes);
  await press('Omitir ejercicio');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** Makes those changes fail, until the returned function is called. */
function rejectIncidents(change: 'INSERT' | 'DELETE') {
  runOnDatabase(`
    CREATE TRIGGER reject_incidents BEFORE ${change} ON workout_incidents
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);
  return () => runOnDatabase('DROP TRIGGER reject_incidents');
}

async function chooseReason(name: string) {
  await fireEvent.press(screen.getByRole('radio', { name }));
}

function repsInput() {
  return screen.getByLabelText('Repeticiones, toca para escribir');
}

function notesInput() {
  return screen.getByLabelText('Observaciones (opcional)');
}

/** What the summary counts, from top to bottom. */
function resultLabels() {
  return screen
    .getAllByLabelText(/^\d+ (ejercicio|serie)/)
    .map((result) => result.props.accessibilityLabel);
}

/** The name of each exercise of the open past workout with what it says, from top to bottom. */
function exerciseResults() {
  return screen.getAllByTestId('exercise-result').map((exercise) =>
    within(exercise)
      .getAllByText(/./)
      .map((text) => text.props.children),
  );
}

/** The titles, from the first one to sound to the last one. */
function scheduledSounds() {
  return listScheduledAlerts().map(({ title }) => title);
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
