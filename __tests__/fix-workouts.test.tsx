import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import {
  pauseQueries,
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { returnToVersionWithoutRest } from '../test-support/previous-versions';
import { readWorkoutSets } from '../test-support/read-workout-sets';
import { startSignedIn } from '../test-support/secure-store';
import {
  listWorkoutUploads,
  serverWorkoutExercises,
  serverWorkoutSets,
  serverWorkouts,
  startSupabaseServer,
} from '../test-support/supabase-server';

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

it('does not save a correction with invalid reps or weight', async () => {
  const repsError = 'Escribe repeticiones entre 1 y 999.';
  const weightError = 'Escribe un peso entre 0,01 y 999,99, o déjalo vacío.';
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await chooseSet(1);

  for (const reps of ['', '0', '1000', '8,5']) {
    await writeSet({ reps });
    await press('Guardar corrección');
    expect(await screen.findByText(repsError)).toBeOnTheScreen();
  }
  await writeSet({ reps: '11' });
  for (const weight of ['0', '1000', '20,555', 'veinte']) {
    await writeSet({ weight });
    await press('Guardar corrección');
    expect(await screen.findByText(weightError)).toBeOnTheScreen();
  }
  expect(setLabels()[0]).toBe('Serie 1, 12 reps × 20 kg, Hecha');

  await chooseSet(2);
  await chooseSet(1);
  expect(shownValues()).toEqual({ reps: '12', weight: '20' });
  expect(screen.queryByText(weightError)).not.toBeOnTheScreen();
  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()[0]).toBe('Serie 1, 12 reps × 20 kg, Hecha');
});

it('keeps the values when the correction cannot be saved', async () => {
  const saveError = 'No se pudo guardar la serie. Inténtalo de nuevo.';
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await chooseSet(1);
  await writeSet({ reps: '11', weight: '22,5' });
  runOnDatabase(`
    CREATE TRIGGER reject_sets BEFORE UPDATE ON workout_sets
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  for (const action of ['Guardar corrección', 'Marcar como no hecha']) {
    await press(action);
    expect(await screen.findByText(saveError)).toBeOnTheScreen();
    expect(shownValues()).toEqual({ reps: '11', weight: '22,5' });
    expect(setLabels()[0]).toBe('Serie 1, 12 reps × 20 kg, Hecha');
    await chooseSet(1);
    expect(screen.queryByText(saveError)).not.toBeOnTheScreen();
  }

  runOnDatabase('DROP TRIGGER reject_sets');
  await press('Guardar corrección');
  await waitFor(() => expect(setLabels()[0]).toBe('Serie 1, 11 reps × 22,5 kg, Hecha'));
  expect(screen.queryByText(saveError)).not.toBeOnTheScreen();
});

it('adds a set with the values of the last one', async () => {
  await openAppWithRoutine([benchPress, flyes]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await chooseSet(2);
  await writeSet({ reps: '8', weight: '27,5' });
  await press('Completar serie 2');
  expect(screen.getByText('1 de 2 ejercicios completados')).toBeOnTheScreen();

  await press('Agregar serie');

  await waitFor(() =>
    expect(setLabels()).toEqual([
      'Serie 1, 12 reps × 20 kg, Hecha',
      'Serie 2, 8 reps × 27,5 kg, Hecha',
      'Serie 3, 8 reps × 27,5 kg, Ahora',
    ]),
  );
  expect(shownValues()).toEqual({ reps: '8', weight: '27,5' });
  expect(screen.getByText('0 de 2 ejercicios completados')).toBeOnTheScreen();
  await press('Agregar serie');
  await writeSet({ reps: '6' });
  await press('Completar serie 4');
  const labels = [
    'Serie 1, 12 reps × 20 kg, Hecha',
    'Serie 2, 8 reps × 27,5 kg, Hecha',
    'Serie 3, 8 reps × 27,5 kg, Ahora',
    'Serie 4, 6 reps × 27,5 kg, Hecha',
  ];
  await waitFor(() => expect(setLabels()).toEqual(labels));
  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(labels);
  expect(shownValues()).toEqual({ reps: '8', weight: '27,5' });

  await press('Completar serie 3');
  await press('Elegir otro ejercicio');
  await finishWorkout();
  await press('Listo');
  await startWorkout();
  await openExercise('Press de banca');
  await press('Agregar serie');
  expect(setLabels()).toHaveLength(3);
  expect(await screen.findByText('Última vez: 8 reps × 27,5 kg')).toBeOnTheScreen();
});

it('removes an extra set that is not done', async () => {
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await press('Completar serie 2');
  await press('Agregar serie');
  await press('Agregar serie');
  await writeSet({ reps: '6' });

  await chooseSet(3);
  await press('Quitar serie');

  const labels = [
    'Serie 1, 12 reps × 20 kg, Hecha',
    'Serie 2, 10 reps × 25 kg, Hecha',
    'Serie 3, 10 reps × 25 kg, Ahora',
  ];
  await waitFor(() => expect(setLabels()).toEqual(labels));
  expect(shownValues()).toEqual({ reps: '6', weight: '25' });
  // The last results and the backup use the position.
  expect(readFromDatabase('SELECT position FROM workout_sets ORDER BY position')).toEqual([
    { position: 1 },
    { position: 2 },
    { position: 3 },
  ]);
  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(labels);

  await press('Completar serie 3');
  await chooseSet(3);
  expect(screen.queryByRole('button', { name: 'Quitar serie' })).not.toBeOnTheScreen();
  await press('Marcar como no hecha');
  await press('Quitar serie');
  await waitFor(() => expect(setLabels()).toEqual(labels.slice(0, 2)));
  expect(screen.getByText('1 de 1 ejercicios completados')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Elegir otro ejercicio' })).toBeOnTheScreen();
});

it('does not offer to remove a planned set', async () => {
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Agregar serie');
  expect(screen.getByRole('button', { name: 'Quitar serie' })).toBeOnTheScreen();

  await chooseSet(1);
  expect(shownValues()).toEqual({ reps: '12', weight: '20' });
  expect(screen.queryByRole('button', { name: 'Quitar serie' })).not.toBeOnTheScreen();
  await press('Completar serie 1');
  await chooseSet(1);
  expect(screen.queryByRole('button', { name: 'Quitar serie' })).not.toBeOnTheScreen();
  await press('Marcar como no hecha');
  expect(setLabels()[0]).toBe('Serie 1, 12 reps × 20 kg, Ahora');
  expect(screen.queryByRole('button', { name: 'Quitar serie' })).not.toBeOnTheScreen();
});

it('shows an error when a set cannot be added or removed', async () => {
  const addError = 'No se pudo agregar la serie. Inténtalo de nuevo.';
  const removeError = 'No se pudo quitar la serie. Inténtalo de nuevo.';
  await openAppWithRoutine([flyes]);
  await startWorkout();
  await openExercise('Aperturas');
  await press('Completar serie 1');
  runOnDatabase(`
    CREATE TRIGGER reject_new_sets BEFORE INSERT ON workout_sets
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await press('Agregar serie');
  expect(await screen.findByText(addError)).toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, 15 reps, Hecha']);
  runOnDatabase('DROP TRIGGER reject_new_sets');
  await press('Agregar serie');
  const labels = ['Serie 1, 15 reps, Hecha', 'Serie 2, 15 reps, Ahora'];
  await waitFor(() => expect(setLabels()).toEqual(labels));
  expect(screen.queryByText(addError)).not.toBeOnTheScreen();

  await writeSet({ reps: '9' });
  runOnDatabase(`
    CREATE TRIGGER reject_removals BEFORE DELETE ON workout_sets
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);
  await press('Quitar serie');
  expect(await screen.findByText(removeError)).toBeOnTheScreen();
  expect(setLabels()).toEqual(labels);
  expect(shownValues()).toMatchObject({ reps: '9' });
  runOnDatabase('DROP TRIGGER reject_removals');
  await press('Quitar serie');
  await waitFor(() => expect(setLabels()).toEqual(['Serie 1, 15 reps, Hecha']));
  expect(screen.queryByText(removeError)).not.toBeOnTheScreen();
});

it('backs up an extra set when the workout finishes', async () => {
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await press('Completar serie 2');
  await press('Volver');
  await openExercise('Press de banca');
  await press('Agregar serie');
  await writeSet({ reps: '9', weight: '27,5' });
  await press('Completar serie 3');

  // The button is pressed before the list of exercises reads the new set.
  const resumeQueries = pauseQueries();
  await press('Volver');
  await press('Finalizar entrenamiento');
  await act(async () => resumeQueries());
  await screen.findByRole('header', { name: 'Rutina A terminada' });

  expect(screen.getByLabelText('3 series realizadas')).toBeOnTheScreen();
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(3));
  expect(serverWorkoutSets).toContainEqual({
    id: expect.any(String),
    workout_exercise_id: serverWorkoutSets[0].workout_exercise_id,
    position: 3,
    planned_reps: 10,
    planned_duration_seconds: null,
    is_to_failure: false,
    planned_weight: 25,
    weight_unit: 'kg',
    reps: 9,
    duration_seconds: null,
    weight: 27.5,
    completed_at: expect.any(String),
    corrected_at: null,
    created_at: expect.any(String),
    updated_at: expect.any(String),
  });
});

it('does not change the routine when adding sets', async () => {
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Agregar serie');
  await press('Completar serie 3');
  await press('Volver');
  await finishWorkout();
  await press('Listo');

  expect(await screen.findByText('1 ejercicio, 2 series')).toBeOnTheScreen();
  await press('Editar Rutina A');
  await openExercise('Press de banca');
  expect(
    screen.getAllByLabelText(/^Repeticiones, serie \d+$/).map((reps) => reps.props.value),
  ).toEqual(['12', '10']);
  await press('Volver');
  await press('Volver');
  await startWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toHaveLength(2);
});

it('discards the workout after confirming and allows another one', async () => {
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await press('Agregar serie');
  await press('Volver');

  await press('Descartar entrenamiento');
  expect(
    await screen.findByRole('header', { name: '¿Descartar este entrenamiento?' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText('Se borrará lo que registraste. No podrás recuperarlo.'),
  ).toBeOnTheScreen();
  await confirm('Descartar entrenamiento');

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(router.canGoBack()).toBe(false);
  expect(screen.queryByRole('button', { name: 'Continuar entrenamiento' })).not.toBeOnTheScreen();
  await startWorkout();
  expect(
    screen.getByRole('button', { name: 'Press de banca, 2 series, Pendiente' }),
  ).toBeOnTheScreen();
  // No screen shows what a discarded workout leaves behind.
  expect(readFromDatabase('SELECT id FROM workouts')).toHaveLength(1);
  expect(readFromDatabase('SELECT id FROM workout_exercises')).toHaveLength(1);
  expect(readFromDatabase('SELECT id FROM workout_sets')).toHaveLength(2);
});

it('keeps the workout when the discard is cancelled or fails', async () => {
  const question = '¿Descartar este entrenamiento?';
  const discardError = 'No se pudo descartar el entrenamiento. Inténtalo de nuevo.';
  const label = 'Press de banca, 1 de 2 series, En curso';
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await press('Volver');

  await press('Descartar entrenamiento');
  await press('Seguir entrenando');
  expect(screen.queryByText(question)).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();

  // The last row to be deleted, so the previous ones must return too.
  runOnDatabase(`
    CREATE TRIGGER reject_discard BEFORE DELETE ON workouts
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);
  await press('Descartar entrenamiento');
  await confirm('Descartar entrenamiento');
  expect(await screen.findByText(discardError)).toBeOnTheScreen();
  await press('Seguir entrenando');
  await press('Descartar entrenamiento');
  expect(screen.queryByText(discardError)).not.toBeOnTheScreen();
  await press('Seguir entrenando');
  await reopenWorkout();
  expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();

  await press('Descartar entrenamiento');
  await confirm('Descartar entrenamiento');
  await screen.findByText(discardError);
  runOnDatabase('DROP TRIGGER reject_discard');
  await confirm('Descartar entrenamiento');
  expect(await screen.findByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
});

it('leaves a discarded workout out of the history, the last results and the server', async () => {
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await writeSet({ reps: '11', weight: '22,5' });
  await press('Completar serie 1');
  await press('Volver');
  await finishWorkout();
  await press('Listo');
  await waitFor(() => expect(listWorkoutUploads()).toHaveLength(1));

  await startWorkout();
  await openExercise('Press de banca');
  await writeSet({ reps: '5', weight: '50' });
  await press('Completar serie 1');
  await press('Volver');
  await press('Descartar entrenamiento');
  await confirm('Descartar entrenamiento');
  await screen.findByRole('header', { name: 'Tus rutinas' });
  await returnToApp();

  expect(listWorkoutUploads()).toHaveLength(1);
  expect(serverWorkouts).toHaveLength(1);
  expect(screen.queryByText('Hay cambios sin sincronizar.')).not.toBeOnTheScreen();
  await press('Historial');
  expect(await screen.findAllByRole('button', { name: /^Rutina A, / })).toHaveLength(1);
  await press('Entrenar');
  await startWorkout();
  await openExercise('Press de banca');
  expect(await screen.findByText('Última vez: 11 reps × 22,5 kg')).toBeOnTheScreen();
});

it('keeps a workout in progress when updating from the previous version', async () => {
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await writeSet({ reps: '11' });
  await press('Completar serie 1');
  await screen.unmount();
  returnToVersionWithoutRest();
  runOnDatabase(`
    ALTER TABLE workout_sets DROP COLUMN is_extra;
    PRAGMA user_version = 12;
  `);

  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');

  await openExercise('Press de banca');
  const labels = ['Serie 1, 11 reps × 20 kg, Hecha', 'Serie 2, 10 reps × 25 kg, Ahora'];
  expect(setLabels()).toEqual(labels);
  expect(screen.queryByRole('button', { name: 'Quitar serie' })).not.toBeOnTheScreen();
  await press('Agregar serie');
  await press('Quitar serie');
  await waitFor(() => expect(setLabels()).toEqual(labels));
});

it('shows that the open workout was deleted elsewhere', async () => {
  const message = 'Este entrenamiento se eliminó en otro dispositivo.';
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');

  finishElsewhere();
  serverWorkouts[0].deleted_at = '2026-12-27T19:00:00.000Z';
  await returnToApp();

  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Press de banca' })).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Finalizar' })).not.toBeOnTheScreen();
  await press('Volver');
  expect(await screen.findByText(message)).toBeOnTheScreen();
  for (const missing of [
    /^Press de banca, /,
    'Finalizar entrenamiento',
    'Descartar entrenamiento',
  ]) {
    expect(screen.queryByRole('button', { name: missing })).not.toBeOnTheScreen();
  }
  await press('Volver');
  expect(await screen.findByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
});

it('does not offer changes in a workout that is already finished', async () => {
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await press('Descartar entrenamiento');
  await press('Seguir entrenando');
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await press('Agregar serie');
  await chooseSet(1);

  finishElsewhere();
  await returnToApp();

  await waitFor(() => expect(setLabels()[0]).toBe('Serie 1, 9 reps × 42,5 kg, Hecha'));
  await chooseSet(1);
  expect(screen.queryByRole('button', { name: 'Guardar corrección' })).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Marcar como no hecha' })).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Agregar serie' })).not.toBeOnTheScreen();
  // The server does not know the extra set, which is still pending on this device.
  expect(setLabels()[2]).toBe('Serie 3, 10 reps × 25 kg, Ahora');
  expect(screen.queryByRole('button', { name: 'Quitar serie' })).not.toBeOnTheScreen();
  await press('Volver');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  expect(screen.queryByRole('button', { name: 'Descartar entrenamiento' })).not.toBeOnTheScreen();
});

it('ignores a second press right after changing the sets', async () => {
  await openAppWithRoutine([flyes]);
  await startWorkout();
  await openExercise('Aperturas');
  await press('Completar serie 1');

  await tap('Agregar serie');
  await waitFor(() => expect(setLabels()).toHaveLength(2));
  await tap('Agregar serie');
  await letPauseEnd();
  expect(setLabels()).toEqual(['Serie 1, 15 reps, Hecha', 'Serie 2, 15 reps, Ahora']);

  await press('Completar serie 2');
  await chooseSet(2);
  await writeSet({ reps: '9' });
  // The other button is pressed while the correction is being saved.
  const resumeQueries = pauseQueries();
  await tap('Guardar corrección');
  await tap('Marcar como no hecha');
  await act(async () => resumeQueries());
  await letPauseEnd();
  expect(setLabels()).toEqual(['Serie 1, 15 reps, Hecha', 'Serie 2, 9 reps, Hecha']);

  await chooseSet(2);
  await tap('Marcar como no hecha');
  // The button that takes its place.
  await tap('Quitar serie');
  await letPauseEnd();
  expect(setLabels()).toEqual(['Serie 1, 15 reps, Hecha', 'Serie 2, 15 reps, Ahora']);

  await press('Agregar serie');
  expect(setLabels()).toHaveLength(3);
  await tap('Quitar serie');
  await waitFor(() => expect(setLabels()).toHaveLength(2));
  await tap('Quitar serie');
  await letPauseEnd();
  expect(setLabels()).toEqual(['Serie 1, 15 reps, Hecha', 'Serie 2, 15 reps, Ahora']);
});

it('changes nothing when the workout was finished under the open screen', async () => {
  await openAppWithRoutine([benchPress]);
  await startWorkout();
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await press('Agregar serie');

  runOnDatabase("UPDATE workouts SET finished_at = '2026-12-28T10:00:00.000Z'");
  const finishedRows = readWorkoutRows();
  await press('Agregar serie');
  expect(
    await screen.findByText('No se pudo agregar la serie. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(readWorkoutRows()).toEqual(finishedRows);
  await press('Quitar serie');
  expect(
    await screen.findByText('No se pudo quitar la serie. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(readWorkoutRows()).toEqual(finishedRows);

  // The list of exercises reads the workout when it opens, so it finishes after that.
  runOnDatabase('UPDATE workouts SET finished_at = NULL');
  await press('Volver');
  runOnDatabase("UPDATE workouts SET finished_at = '2026-12-28T10:00:00.000Z'");
  await press('Descartar entrenamiento');
  await confirm('Descartar entrenamiento');
  expect(
    await screen.findByText('No se pudo descartar el entrenamiento. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(readWorkoutRows()).toEqual(finishedRows);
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
  await press('Crear ejercicio nuevo');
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

/** From the list of exercises, with some pending. */
async function finishWorkout() {
  await press('Finalizar entrenamiento');
  await confirm('Finalizar entrenamiento');
  await screen.findByRole('header', { name: 'Rutina A terminada' });
}

/** The panel can repeat the label of the button that opened it, and is the last one on the screen. */
async function confirm(name: string) {
  await fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

/** Lets the sync that starts when returning end. */
async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

/** This device was restored: another one finished its open workout, with every planned set done. */
function finishElsewhere() {
  const [workout] = readFromDatabase('SELECT * FROM workouts') as typeof serverWorkouts;
  serverWorkouts.push({ ...workout, finished_at: '2026-12-27T18:30:15.000Z' });
  serverWorkoutExercises.push(
    ...(readFromDatabase('SELECT * FROM workout_exercises') as typeof serverWorkoutExercises),
  );
  const sets = readWorkoutSets().filter((set) => set.is_extra === 0);
  const result = { reps: 9, weight: 42.5, completed_at: '2026-12-27T18:10:00.000Z' };
  serverWorkoutSets.push(...sets.map((set) => ({ ...set, ...result })));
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

function readWorkoutRows() {
  return ['workouts', 'workout_exercises', 'workout_sets'].map((table) =>
    readFromDatabase(`SELECT * FROM ${table} ORDER BY id`),
  );
}

/** Without waiting for the time when the buttons ignore presses. */
async function tap(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}

async function letPauseEnd() {
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}
