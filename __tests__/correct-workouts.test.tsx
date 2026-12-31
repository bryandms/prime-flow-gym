import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import {
  holdQueries,
  pauseQueries,
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { returnToVersionWithoutRest } from '../test-support/previous-versions';
import { startSignedIn } from '../test-support/secure-store';
import {
  lastUpload,
  listUploads,
  loseConnection,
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

it('corrects the reps and weight of a past set', async () => {
  await openAppWithRoutine([benchPress, flyes]);
  await doWorkout([benchPress, flyes]);
  await openPastWorkout();

  await openCorrection('Press de banca');
  expect(screen.getByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(screen.getByText('Deja vacías las series que no hiciste.')).toBeOnTheScreen();
  expect(shownSets()).toEqual([
    ['12', '20'],
    ['10', '25'],
  ]);
  for (const missing of ['Agregar serie', 'Igualar todas', 'Quitar serie 1']) {
    expect(screen.queryByRole('button', { name: missing })).not.toBeOnTheScreen();
  }
  expect(screen.queryByRole('radio')).not.toBeOnTheScreen();
  await writeSet(2, { reps: '8', weight: '27,5' });
  await saveCorrection();

  expect(exerciseResults()).toEqual([
    ['Press de banca', '12 × 20 kg, 8 × 27,5 kg'],
    ['Aperturas', '15 reps'],
  ]);
  expect(screen.getByText('Corregir este registro no cambia la rutina.')).toBeOnTheScreen();
});

it('marks a set as done or not done', async () => {
  await openAppWithRoutine([benchPress, flyes]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await doWorkout([benchPress]);
  await openPastWorkout();
  expect(exerciseResults()).toEqual([
    ['Press de banca', '12 × 20 kg, 10 × 25 kg'],
    ['Aperturas', 'Sin hacer'],
  ]);

  await openCorrection('Press de banca');
  await writeSet(1, { reps: '', weight: '' });
  await saveCorrection();
  expect(exerciseResults()[0]).toEqual(['Press de banca', '10 × 25 kg, 1 serie sin hacer']);

  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await openCorrection('Aperturas');
  expect(shownSets()).toEqual([['', '']]);
  await writeSet(1, { reps: '14' });
  await saveCorrection();
  expect(exerciseResults()).toEqual([
    ['Press de banca', '10 × 25 kg, 1 serie sin hacer'],
    ['Aperturas', '14 reps'],
  ]);
  // No screen shows when a set was done.
  expect(
    readFromDatabase(`
      SELECT workout_sets.completed_at = workouts.finished_at AS has_end_date
      FROM workout_sets JOIN workouts WHERE workout_sets.reps = 14
    `),
  ).toEqual([{ has_end_date: 1 }]);

  await openCorrection('Press de banca');
  expect(shownSets()).toEqual([
    ['', ''],
    ['10', '25'],
  ]);
  await press('Volver');
  await press('Volver');
  expect(
    await screen.findByRole('button', { name: /, 2 series, 1 ejercicio sin completar$/ }),
  ).toBeOnTheScreen();
});

it('does not save invalid reps or weight', async () => {
  const repsError = 'Escribe repeticiones entre 1 y 999.';
  const weightError = 'Escribe un peso entre 0,01 y 999,99, o déjalo vacío.';
  await openAppWithRoutine([benchPress]);
  await doWorkout([benchPress]);
  await openPastWorkout();
  await openCorrection('Press de banca');

  for (const reps of ['0', '1000', '2,5', '']) {
    await writeSet(1, { reps });
    await press('Listo');
    expect(await screen.findByText(repsError)).toBeOnTheScreen();
    expect(screen.queryByText(weightError)).not.toBeOnTheScreen();
  }
  // Without weight either, the set was not done.
  await writeSet(1, { weight: '' });
  await waitFor(() => expect(screen.queryByText(repsError)).not.toBeOnTheScreen());
  await writeSet(1, { reps: '9' });
  for (const weight of ['0', '1000', '2,555']) {
    await writeSet(1, { weight });
    await press('Listo');
    expect(await screen.findByText(weightError)).toBeOnTheScreen();
  }

  await press('Volver');
  await screen.findByRole('header', { name: 'Historial' });
  expect(exerciseResults()).toEqual([['Press de banca', '12 × 20 kg, 10 × 25 kg']]);
});

it('keeps what was written when saving fails', async () => {
  const saveError = 'No se pudo guardar el ejercicio. Inténtalo de nuevo.';
  await openAppWithRoutine([benchPress]);
  await doWorkout([benchPress]);
  await openPastWorkout();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '9', weight: '22,5' });
  await writeSet(2, { reps: '', weight: '' });
  // The second set cannot be added, so the first one must be undone too.
  runOnDatabase(`
    CREATE TRIGGER reject_entries BEFORE INSERT ON outbox
    WHEN new.table_name = 'workout_sets' AND new.row_id IN (
      SELECT id FROM workout_sets WHERE position = 2
    )
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await press('Listo');

  expect(await screen.findByText(saveError)).toBeOnTheScreen();
  expect(shownSets()).toEqual([
    ['9', '22,5'],
    ['', ''],
  ]);
  expect(readFromDatabase('SELECT reps, weight FROM workout_sets ORDER BY position')).toEqual([
    { reps: 12, weight: 20 },
    { reps: 10, weight: 25 },
  ]);

  runOnDatabase('DROP TRIGGER reject_entries');
  const resumeQueries = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  expect(await screen.findByRole('button', { name: 'Guardando…' })).toBeBusy();
  expect(screen.queryByText(saveError)).not.toBeOnTheScreen();
  // What is being saved was already read, so an edit made now would be lost.
  await writeSet(1, { reps: '5' });
  expect(shownSets()[0]).toEqual(['9', '22,5']);
  await act(async () => resumeQueries());
  await screen.findByRole('header', { name: 'Historial' });
  expect(exerciseResults()).toEqual([['Press de banca', '9 × 22,5 kg, 1 serie sin hacer']]);
});

it('shows the corrected values as the last result', async () => {
  await openAppWithRoutine([benchPress]);
  await doWorkout([benchPress]);
  await openPastWorkout();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '9', weight: '22,5' });
  await writeSet(2, { reps: '', weight: '' });
  await saveCorrection();
  await press('Volver');
  await press('Entrenar');

  await startWorkout();
  await openExercise('Press de banca');

  expect(await screen.findByText('Última vez: 9 reps × 22,5 kg')).toBeOnTheScreen();
  await completeSet(1);
  await screen.findByRole('button', { name: 'Completar serie 2' });
  expect(screen.queryByText(/^Última vez: /)).not.toBeOnTheScreen();
});

it('deletes a past workout after confirming', async () => {
  await openAppWithRoutine([benchPress]);
  await doWorkout([benchPress]);
  await doWorkout([]);
  await openHistory();
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, .*, 2 series$/ }));
  await screen.findByRole('header', { name: 'Rutina A' });

  await press('Eliminar entrenamiento');
  expect(
    await screen.findByRole('header', { name: '¿Eliminar este entrenamiento?' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('No podrás recuperarlo.')).toBeOnTheScreen();
  await confirmDeletion();

  await screen.findByTestId('workout-list');
  expect(screen.getAllByRole('button', { name: /^Rutina A, / })).toHaveLength(1);
  expect(screen.getByRole('button', { name: /, 0 series, / })).toBeOnTheScreen();
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await openHistory();
  expect(await screen.findAllByRole('button', { name: /^Rutina A, / })).toHaveLength(1);
});

it('keeps the workout when the deletion is cancelled or fails', async () => {
  const question = '¿Eliminar este entrenamiento?';
  const deletionError = 'No se pudo eliminar el entrenamiento. Inténtalo de nuevo.';
  await openAppWithRoutine([benchPress]);
  await doWorkout([benchPress]);
  await openPastWorkout();

  await press('Eliminar entrenamiento');
  await press('Cancelar');
  expect(screen.queryByText(question)).not.toBeOnTheScreen();
  expect(exerciseResults()).toEqual([['Press de banca', '12 × 20 kg, 10 × 25 kg']]);

  runOnDatabase(`
    CREATE TRIGGER reject_entries BEFORE INSERT ON outbox
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);
  await press('Eliminar entrenamiento');
  await confirmDeletion();
  expect(await screen.findByText(deletionError)).toBeOnTheScreen();
  expect(screen.getByText(question)).toBeOnTheScreen();
  await press('Cancelar');
  await press('Volver');
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, .*, 2 series$/ }));
  await screen.findByRole('header', { name: 'Rutina A' });

  runOnDatabase('DROP TRIGGER reject_entries');
  await press('Eliminar entrenamiento');
  expect(screen.queryByText(deletionError)).not.toBeOnTheScreen();
  await confirmDeletion();
  expect(await screen.findByText('Aún no tienes entrenamientos.')).toBeOnTheScreen();
});

it('leaves a deleted workout out of the last results', async () => {
  await openAppWithRoutine([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await doWorkout([benchPress]);
  await openPastWorkout();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '9', weight: '22,5' });
  await saveCorrection();
  await press('Volver');
  await press('Entrenar');
  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await doWorkout([benchPress]);
  await openHistory();
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, martes 29 / }));
  await screen.findByText('12 × 20 kg, 10 × 25 kg');
  await press('Eliminar entrenamiento');
  await confirmDeletion();
  await press('Entrenar');

  await startWorkout();
  await openExercise('Press de banca');

  expect(await screen.findByText('Última vez: 9 reps × 22,5 kg')).toBeOnTheScreen();
});

it('does not change the routine when correcting or deleting', async () => {
  await openAppWithRoutine([benchPress]);
  await doWorkout([benchPress]);
  await openPastWorkout();

  await openCorrection('Press de banca');
  await writeSet(1, { reps: '9', weight: '22,5' });
  await writeSet(2, { reps: '', weight: '' });
  await saveCorrection();
  await press('Volver');
  await expectRoutineUnchanged();

  await openPastWorkout();
  await press('Eliminar entrenamiento');
  await confirmDeletion();
  await expectRoutineUnchanged();
});

it('uploads an offline correction and deletion once', async () => {
  await openAppWithRoutine([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await doWorkout([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await doWorkout([benchPress]);
  // This phone has not downloaded them yet, so the next download brings them without the changes.
  await waitFor(() => expect(serverWorkouts).toHaveLength(2));
  const [correctedWorkout, deletedWorkout] = serverWorkouts.map((workout) => ({ ...workout }));

  const recoverConnection = await goOffline();
  await openHistory();
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, lunes 28 / }));
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '9', weight: '22,5' });
  await writeSet(2, { reps: '', weight: '' });
  await saveCorrection();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '8' });
  await saveCorrection();
  await press('Volver');
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, martes 29 / }));
  await press('Eliminar entrenamiento');
  await confirmDeletion();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  const previousUploads = listUploads().length;
  await recoverConnection();

  expect(serverWorkouts).toEqual([
    correctedWorkout,
    { ...deletedWorkout, updated_at: expect.any(String), deleted_at: expect.any(String) },
  ]);
  expect(serverWorkoutSets).toHaveLength(4);
  expect(serverWorkoutSets.filter((set) => set.corrected_at)).toEqual([
    expect.objectContaining({ position: 1, reps: 8, weight: 22.5, weight_unit: 'kg' }),
    expect.objectContaining({ position: 2, reps: null, weight: null, completed_at: null }),
  ]);
  expect(listUploads()).toHaveLength(previousUploads + 1);
  expect(lastUpload().workouts).toHaveLength(1);
  expect(lastUpload().workout_sets).toHaveLength(2);

  await returnToApp();
  expect(listUploads()).toHaveLength(previousUploads + 1);
  expect(await screen.findAllByRole('button', { name: /^Rutina A, / })).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: /^Rutina A, lunes 28 / }));
  await screen.findByRole('header', { name: 'Rutina A' });
  expect(exerciseResults()).toEqual([['Press de banca', '8 × 22,5 kg, 1 serie sin hacer']]);
});

it('shows corrections and deletions from another device', async () => {
  await openAppWithRoutine([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await doWorkout([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await doWorkout([benchPress]);
  await returnToApp();
  await openHistory();
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, lunes 28 / }));
  await screen.findByRole('header', { name: 'Rutina A' });

  correctElsewhere(1, { reps: 9, weight: 22.5 }, new Date(2026, 11, 29, 11, 0, 0));
  deleteElsewhere(serverWorkouts[1]);
  await returnToApp();

  await screen.findByText('9 × 22,5 kg, 10 × 25 kg');
  await press('Volver');
  expect(await screen.findAllByRole('button', { name: /^Rutina A, / })).toHaveLength(1);

  const recoverConnection = await goOffline();
  jest.setSystemTime(new Date(2026, 11, 29, 13, 0, 0));
  await openPastWorkout();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '7' });
  await writeSet(2, { reps: '6' });
  await saveCorrection();
  correctElsewhere(1, { reps: 5, weight: 50 }, new Date(2026, 11, 29, 12, 0, 0));
  correctElsewhere(
    2,
    { reps: null, weight: null, completed_at: null },
    new Date(2026, 11, 29, 14, 0, 0),
  );
  await recoverConnection();

  expect(await screen.findByText('7 × 22,5 kg, 1 serie sin hacer')).toBeOnTheScreen();
  expect(setsOfFirstWorkout()).toEqual([
    expect.objectContaining({ position: 1, reps: 7, weight: 22.5 }),
    expect.objectContaining({ position: 2, reps: null, weight: null, completed_at: null }),
  ]);
});

it('keeps what is being written when a download arrives', async () => {
  await openAppWithRoutine([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await doWorkout([benchPress]);
  await returnToApp();
  await openPastWorkout();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '7' });

  correctElsewhere(1, { reps: 9, weight: 22.5 }, new Date(2026, 11, 29, 11, 0, 0));
  correctElsewhere(2, { reps: 8, weight: 30 }, new Date(2026, 11, 29, 11, 0, 0));
  await returnToApp();

  await waitFor(() =>
    expect(shownSets()).toEqual([
      ['7', '22,5'],
      ['8', '30'],
    ]),
  );
  jest.setSystemTime(new Date(2026, 11, 29, 12, 0, 0));
  await saveCorrection();
  expect(exerciseResults()).toEqual([['Press de banca', '7 × 22,5 kg, 8 × 30 kg']]);
  await waitFor(() =>
    expect(setsOfFirstWorkout()).toEqual([
      expect.objectContaining({ reps: 7, weight: 22.5 }),
      // Not corrected here, so it keeps the date of the other device.
      expect.objectContaining({
        reps: 8,
        weight: 30,
        corrected_at: new Date(2026, 11, 29, 11, 0, 0).toISOString(),
      }),
    ]),
  );
});

it('shows that the open workout was deleted elsewhere', async () => {
  const deletedMessage = 'Este entrenamiento se eliminó en otro dispositivo.';
  await openAppWithRoutine([benchPress]);
  await doWorkout([benchPress]);
  await returnToApp();
  await openPastWorkout();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '7' });

  deleteElsewhere(serverWorkouts[0]);
  await returnToApp();

  expect(await screen.findByText(deletedMessage)).toBeOnTheScreen();
  expect(screen.queryByLabelText('Repeticiones, serie 1')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Listo' })).not.toBeOnTheScreen();
  await press('Volver');
  await screen.findByRole('header', { name: 'Historial' });
  expect(await screen.findByText(deletedMessage)).toBeOnTheScreen();
  expect(screen.queryByTestId('exercise-result')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Eliminar entrenamiento' })).not.toBeOnTheScreen();
  await press('Volver');
  expect(await screen.findByText('Aún no tienes entrenamientos.')).toBeOnTheScreen();
});

it('keeps workouts and pending changes when updating', async () => {
  await openAppWithRoutine([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 27, 10, 0, 0));
  await doWorkout([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await doWorkout([benchPress]);
  correctElsewhere(1, { reps: 9, weight: 22.5 }, new Date(2026, 11, 28, 11, 0, 0));
  deleteElsewhere(serverWorkouts[1]);
  await returnToApp();
  const recoverRequests = loseConnection();
  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await doWorkout([benchPress]);
  await startWorkout();
  await screen.unmount();
  returnToVersionWithoutCorrections();
  recoverRequests();

  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByRole('button', { name: 'Continuar entrenamiento' })).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(serverWorkouts).toHaveLength(3);
  expect(serverWorkoutSets).toHaveLength(6);
  await openHistory();
  await screen.findByRole('button', { name: /^Rutina A, martes 29 .*, 2 series$/ });
  // The previous version downloaded it, but did not know that it was deleted.
  expect(screen.queryByRole('button', { name: /^Rutina A, lunes 28 / })).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: /^Rutina A, domingo 27 / }));
  await screen.findByRole('header', { name: 'Rutina A' });
  expect(exerciseResults()).toEqual([['Press de banca', '9 × 22,5 kg, 10 × 25 kg']]);
  expect(readFromDatabase('SELECT id FROM outbox')).toEqual([]);
});

it('shows in the summary that the workout was deleted elsewhere', async () => {
  await openAppWithRoutine([benchPress]);
  await finishWorkout([benchPress]);
  await returnToApp();
  expect(screen.getByLabelText('2 series realizadas')).toBeOnTheScreen();

  deleteElsewhere(serverWorkouts[0]);
  await returnToApp();

  expect(
    await screen.findByText('Este entrenamiento se eliminó en otro dispositivo.'),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Rutina A terminada' })).not.toBeOnTheScreen();
  expect(screen.queryByLabelText('2 series realizadas')).not.toBeOnTheScreen();
  await press('Listo');
  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
});

it('keeps the last correction when the clock of the phone moves back', async () => {
  await openAppWithRoutine([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await doWorkout([benchPress]);
  await returnToApp();
  await openPastWorkout();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '9' });
  await saveCorrection();
  await returnToApp();
  expect(setsOfFirstWorkout()[0].reps).toBe(9);

  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  // Twice, because each date is also the start of the next one.
  for (const reps of [8, 7]) {
    await openCorrection('Press de banca');
    await writeSet(1, { reps: String(reps) });
    await saveCorrection();
    await returnToApp();
    await returnToApp();

    expect(setsOfFirstWorkout()[0].reps).toBe(reps);
    expect(exerciseResults()).toEqual([['Press de banca', `${reps} × 20 kg, 10 × 25 kg`]]);
  }
});

it('stays on the correction until it is saved', async () => {
  await openAppWithRoutine([benchPress]);
  await doWorkout([benchPress]);
  await openPastWorkout();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '9' });

  const resumeQueries = pauseQueries();
  await press('Listo');
  await screen.findByRole('button', { name: 'Guardando…' });
  await press('Volver');
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
  await act(async () => resumeQueries());

  await screen.findByRole('header', { name: 'Historial' });
  expect(exerciseResults()).toEqual([['Press de banca', '9 × 20 kg, 10 × 25 kg']]);
});

it('does not change what is being saved when a download arrives', async () => {
  await openAppWithRoutine([benchPress]);
  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await doWorkout([benchPress]);
  await returnToApp();
  await openPastWorkout();
  await openCorrection('Press de banca');
  await writeSet(1, { reps: '7' });
  correctElsewhere(2, { reps: 8, weight: 30 }, new Date(2026, 11, 29, 11, 0, 0));

  // The download is saved, but the screen loads it once the correction is being saved.
  const loadWorkout = holdQueries('deleted_at AS deletedAt');
  const saveCorrections = holdQueries('UPDATE workout_sets');
  await returnToApp();
  await press('Listo');
  await screen.findByRole('button', { name: 'Guardando…' });
  await act(async () => loadWorkout());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(shownSets()).toEqual([
    ['7', '20'],
    ['10', '25'],
  ]);
  await act(async () => saveCorrections());
  await screen.findByRole('header', { name: 'Historial' });
  await returnToApp();
  expect(exerciseResults()).toEqual([['Press de banca', '7 × 20 kg, 8 × 30 kg']]);
  expect(setsOfFirstWorkout()).toEqual([
    expect.objectContaining({ reps: 7, weight: 20 }),
    expect.objectContaining({ reps: 8, weight: 30 }),
  ]);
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
  for (const [index, values] of sets.entries()) {
    if (index > 0) await press('Agregar serie');
    await writeSet(index + 1, values);
  }
  await press('Listo');
  await screen.findByRole('header', { name: 'Editar rutina' });
}

/** Does the given exercises with their planned values, and returns to the routines. */
async function doWorkout(exercises: ExerciseValues[]) {
  await finishWorkout(exercises);
  await press('Listo');
}

/** The same, but stays on the summary. */
async function finishWorkout(exercises: ExerciseValues[]) {
  await startWorkout();
  for (const { name, sets } of exercises) {
    await openExercise(name);
    for (const index of sets.keys()) await completeSet(index + 1);
    await press('Volver');
    await screen.findByRole('header', { name: 'Elige un ejercicio' });
  }
  await press('Finalizar entrenamiento');
  // With pending exercises, a panel asks and repeats the label of the button that opened it.
  const confirmation = screen.queryAllByRole('button', { name: 'Finalizar entrenamiento' }).at(-1);
  if (confirmation) await fireEvent.press(confirmation);
  await screen.findByRole('header', { name: 'Rutina A terminada' });
}

async function startWorkout() {
  await press('Iniciar Rutina A');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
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

async function openHistory() {
  await press('Historial');
  await screen.findByRole('header', { name: 'Historial' });
}

async function openPastWorkout() {
  await openHistory();
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, / }));
  await screen.findByRole('header', { name: 'Rutina A' });
}

async function openCorrection(exerciseName: string) {
  await press(`Corregir ${exerciseName}`);
  await screen.findByRole('header', { name: exerciseName });
}

async function writeSet(position: number, { reps, weight }: Partial<SetValues>) {
  if (reps !== undefined) await fireEvent.changeText(repsInput(position), reps);
  if (weight !== undefined) await fireEvent.changeText(weightInput(position), weight);
}

async function saveCorrection() {
  await press('Listo');
  await screen.findByRole('header', { name: 'Historial' });
}

/** The panel repeats the label of the button that opened it, and is the last one on the screen. */
async function confirmDeletion() {
  await fireEvent.press(screen.getAllByRole('button', { name: 'Eliminar entrenamiento' }).at(-1)!);
}

async function expectRoutineUnchanged() {
  await press('Entrenar');
  await press('Editar Rutina A');
  await openExercise('Press de banca');
  expect(shownSets()).toEqual([
    ['12', '20'],
    ['10', '25'],
  ]);
  await press('Volver');
  await screen.findByRole('header', { name: 'Editar rutina' });
  await press('Volver');
}

/** Turns on airplane mode, until the returned function is called. */
async function goOffline() {
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());

  return async () => {
    recoverRequests();
    await act(async () => reconnectNetwork());
    await act(async () => jest.advanceTimersByTimeAsync(1_000));
  };
}

/** Lets the sync that starts when returning end. */
async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

/** The sets on the server of the first workout, by position. */
function setsOfFirstWorkout() {
  const { id } = serverWorkoutExercises.find(
    ({ workout_id: workoutId }) => workoutId === serverWorkouts[0].id,
  )!;
  return serverWorkoutSets
    .filter(({ workout_exercise_id: exerciseId }) => exerciseId === id)
    .sort((first, second) => first.position - second.position);
}

type Result = Partial<(typeof serverWorkoutSets)[number]>;

/** Another device corrects a set of the first workout. */
function correctElsewhere(position: number, result: Result, date: Date) {
  const correctedAt = date.toISOString();
  Object.assign(setsOfFirstWorkout()[position - 1], {
    ...result,
    corrected_at: correctedAt,
    updated_at: correctedAt,
  });
}

function deleteElsewhere(workout: (typeof serverWorkouts)[number]) {
  const deletedAt = new Date().toISOString();
  Object.assign(workout, { deleted_at: deletedAt, updated_at: deletedAt });
}

/** Leaves the device as the version that could not correct or delete workouts did. */
function returnToVersionWithoutCorrections() {
  returnToVersionWithoutRest();
  runOnDatabase(`
    ALTER TABLE workouts DROP COLUMN deleted_at;
    ALTER TABLE workout_sets DROP COLUMN corrected_at;
    ALTER TABLE workout_sets DROP COLUMN is_extra;
    PRAGMA user_version = 11;
  `);
}

function repsInput(position: number) {
  return screen.getByLabelText(`Repeticiones, serie ${position}`);
}

function weightInput(position: number) {
  return screen.getByLabelText(`Peso en kg, serie ${position}`);
}

/** The reps and weight in the fields of each set. */
function shownSets() {
  return screen
    .getAllByLabelText(/^Repeticiones, serie \d+$/)
    .map((reps, index) => [reps.props.value, weightInput(index + 1).props.value]);
}

/** The name of each exercise of the open workout with what was done, from top to bottom. */
function exerciseResults() {
  return screen.getAllByTestId('exercise-result').map((exercise) =>
    within(exercise)
      .getAllByText(/./)
      .map((text) => text.props.children),
  );
}

async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}
