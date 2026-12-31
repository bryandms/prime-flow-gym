import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import {
  pauseQueries,
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { returnToVersionWithoutRest } from '../test-support/previous-versions';
import { readWorkoutSets } from '../test-support/read-workout-sets';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import {
  account,
  listWorkoutUploads,
  loseConnection,
  loseReplies,
  serverExercises,
  serverPlannedSets,
  serverRoutines,
  serverWorkoutExercises,
  serverWorkoutSets,
  serverWorkouts,
  startSupabaseServer,
} from '../test-support/supabase-server';

type SetValues = { reps: string; weight?: string };
type ExerciseValues = { name: string; weightUnit?: 'kg' | 'lb'; sets: SetValues[] };

const benchPress: ExerciseValues = {
  name: 'Press de banca',
  sets: [
    { reps: '12', weight: '20' },
    { reps: '10', weight: '25' },
  ],
};
const flyes: ExerciseValues = { name: 'Aperturas', sets: [{ reps: '15' }] };

const OFFLINE_NOTICE = 'Sin conexión. Tus cambios están guardados en el teléfono.';
const PENDING_NOTICE = 'Hay cambios sin sincronizar.';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('starts a workout with the exercises and sets of the routine', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);

  await startWorkout('Rutina A');

  expect(await screen.findByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(exerciseLabels()).toEqual([
    'Press de banca, 2 series, Pendiente',
    'Aperturas, 1 serie, Pendiente',
  ]);
});

it('starts a workout offline', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  loseConnection();
  await act(async () => disconnectNetwork());

  await startWorkout('Rutina A');

  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('keeps the workout in progress after reopening the app', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  await startWorkout('Rutina A');

  await reopenWorkout();

  expect(screen.getByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(exerciseLabels()).toEqual([
    'Press de banca, 2 series, Pendiente',
    'Aperturas, 1 serie, Pendiente',
  ]);
});

it('does not offer to start another workout while one is in progress', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await createRoutine('Rutina B', [flyes]);
  expect(await screen.findByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Iniciar Rutina B' })).toBeOnTheScreen();

  await startWorkout('Rutina A');
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

  expect(
    await screen.findByText('Finaliza o descarta este entrenamiento para iniciar otro.'),
  ).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Iniciar/ })).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Continuar entrenamiento' })).toBeOnTheScreen();
});

it('starts only one workout when the button is pressed twice', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  const startButton = await screen.findByRole('button', { name: 'Iniciar Rutina A' });

  const resumeQueries = pauseQueries();
  await fireEvent.press(startButton);
  await fireEvent.press(startButton);
  await act(async () => resumeQueries());
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(await screen.findAllByRole('button', { name: 'Continuar entrenamiento' })).toHaveLength(1);
});

it('does not offer to start a routine without sets', async () => {
  await openAppWithRoutine('Rutina A', []);

  expect(await screen.findByText('Agrega ejercicios para entrenar.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Iniciar Rutina A' })).not.toBeOnTheScreen();

  await openEditor('Rutina A');
  await addExercise(benchPress);
  await addExercise(flyes);
  await screen.unmount();
  // Another device can remove every set of an exercise.
  runOnDatabase(`
    UPDATE planned_sets SET deleted_at = '2026-01-01T00:00:00.000Z' WHERE reps = 15
  `);
  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByText('1 ejercicio, 2 series')).toBeOnTheScreen();
  await startWorkout('Rutina A');

  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('keeps the workout unchanged when its routine changes or is deleted', async () => {
  const labels = ['Press de banca, 2 series, Pendiente', 'Aperturas, 1 serie, Pendiente'];
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  await startWorkout('Rutina A');
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

  await openEditor('Rutina A');
  await openExerciseEditor(benchPress);
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar serie 1' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await openExerciseEditor(flyes);
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar ejercicio' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Rutina B');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  expect(await screen.findByText('Rutina B')).toBeOnTheScreen();

  await continueWorkout();
  expect(screen.getByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(exerciseLabels()).toEqual(labels);
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));

  await openEditor('Rutina B');
  await fireEvent.press(screen.getByRole('button', { name: 'Eliminar rutina' }));
  await screen.findByRole('header', { name: '¿Eliminar Rutina B?' });
  await fireEvent.press(screen.getAllByRole('button', { name: 'Eliminar rutina' }).at(-1)!);
  await waitFor(() => expect(screen.queryByText('Rutina B')).not.toBeOnTheScreen());

  await continueWorkout();
  expect(screen.getByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(exerciseLabels()).toEqual(labels);
  await openExercise('Press de banca');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 20 kg, Ahora',
    'Serie 2, 10 reps × 25 kg, Pendiente',
  ]);
});

it('shows an error when the workout cannot be started', async () => {
  const startError = 'No se pudo iniciar el entrenamiento. Inténtalo de nuevo.';
  await openAppWithRoutine('Rutina A', [benchPress]);
  runOnDatabase(`
    CREATE TRIGGER reject_sets BEFORE INSERT ON workout_sets
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await fireEvent.press(await screen.findByRole('button', { name: 'Iniciar Rutina A' }));

  expect(await screen.findByText(startError)).toBeOnTheScreen();
  await reopenApp();
  expect(await screen.findByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Continuar entrenamiento' })).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Iniciar Rutina A' }));
  expect(await screen.findByText(startError)).toBeOnTheScreen();
  runOnDatabase('DROP TRIGGER reject_sets');
  await startWorkout('Rutina A');
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(screen.queryByText(startError)).not.toBeOnTheScreen();
});

it('keeps the routines when updating from the previous version', async () => {
  startWithPreviousVersion();

  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.getByText('1 ejercicio, 2 series')).toBeOnTheScreen();
  await startWorkout('Rutina A');
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('starts each set with its planned values and unit', async () => {
  const benchPressInPounds: ExerciseValues = {
    name: 'Press de banca',
    weightUnit: 'lb',
    sets: [{ reps: '12', weight: '22,5' }, { reps: '1' }],
  };
  await openAppWithRoutine('Rutina A', [benchPressInPounds, flyes]);
  await startWorkout('Rutina A');

  await openExercise('Press de banca');
  expect(setLabels()).toEqual(['Serie 1, 12 reps × 22,5 lb, Ahora', 'Serie 2, 1 rep, Pendiente']);
  expect(setValues()).toEqual({ reps: '12', weight: '22,5', weightUnit: 'lb' });
  await chooseSet(2);
  expect(setLabels()).toEqual(['Serie 1, 12 reps × 22,5 lb, Pendiente', 'Serie 2, 1 rep, Ahora']);
  expect(setValues()).toEqual({ reps: '1', weight: '', weightUnit: 'lb' });

  await returnToExercises();
  await openExercise('Aperturas');
  expect(setLabels()).toEqual(['Serie 1, 15 reps, Ahora']);
  expect(setValues()).toEqual({ reps: '15', weight: '', weightUnit: 'kg' });
});

it('saves the weight and reps done, also after reopening the app', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  await completeSet(1, { reps: '11', weight: '22,5' });

  const labels = ['Serie 1, 11 reps × 22,5 kg, Hecha', 'Serie 2, 10 reps × 25 kg, Ahora'];
  await waitFor(() => expect(setLabels()).toEqual(labels));
  expect(setValues()).toEqual({ reps: '10', weight: '25', weightUnit: 'kg' });

  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(labels);
  expect(setValues()).toEqual({ reps: '10', weight: '25', weightUnit: 'kg' });
});

it('leaves an exercise unfinished and resumes it later', async () => {
  const longFlyes: ExerciseValues = { name: 'Aperturas', sets: [{ reps: '15' }, { reps: '14' }] };
  await openAppWithRoutine('Rutina A', [benchPress, longFlyes]);
  await startWorkout('Rutina A');

  await openExercise('Press de banca');
  await completeSet(1);
  await returnToExercises();
  await waitFor(() =>
    expect(exerciseLabels()).toEqual([
      'Press de banca, 1 de 2 series, En curso',
      'Aperturas, 2 series, Pendiente',
    ]),
  );
  await openExercise('Aperturas');
  await completeSet(1);
  await reopenWorkout();

  expect(exerciseLabels()).toEqual([
    'Press de banca, 1 de 2 series, En curso',
    'Aperturas, 1 de 2 series, En curso',
  ]);
  await openExercise('Press de banca');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 20 kg, Hecha',
    'Serie 2, 10 reps × 25 kg, Ahora',
  ]);
});

it('completes the sets of an exercise in any order', async () => {
  const threeSets: ExerciseValues = {
    name: 'Fondos',
    sets: [{ reps: '12' }, { reps: '10' }, { reps: '8' }],
  };
  await openAppWithRoutine('Rutina A', [threeSets]);
  await startWorkout('Rutina A');
  await openExercise('Fondos');

  await fireEvent.changeText(repsInput(), '11');
  await chooseSet(3);
  await completeSet(3, { reps: '7' });

  await waitFor(() =>
    expect(setLabels()).toEqual([
      'Serie 1, 12 reps, Ahora',
      'Serie 2, 10 reps, Pendiente',
      'Serie 3, 7 reps, Hecha',
    ]),
  );
  expect(setValues()).toMatchObject({ reps: '11' });
  await chooseSet(2);
  await completeSet(2);
  await waitFor(() =>
    expect(setLabels()).toEqual([
      'Serie 1, 12 reps, Ahora',
      'Serie 2, 10 reps, Hecha',
      'Serie 3, 7 reps, Hecha',
    ]),
  );

  await chooseSet(3);
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps, Pendiente',
    'Serie 2, 10 reps, Hecha',
    'Serie 3, 7 reps, Hecha',
  ]);
  expect(setValues()).toMatchObject({ reps: '7' });
  await chooseSet(1);
  expect(setValues()).toMatchObject({ reps: '11' });
});

it('shows an exercise as done when all its sets are completed', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  await startWorkout('Rutina A');
  expect(progressLabel()).toBe('Progreso: 0 de 2 ejercicios resueltos');

  await openExercise('Press de banca');
  expect(screen.getByText('0 de 2 ejercicios completados')).toBeOnTheScreen();
  await completeSet(1);
  await completeSet(2);

  expect(await screen.findByText('1 de 2 ejercicios completados')).toBeOnTheScreen();
  expect(progressLabel()).toBe('Progreso: 1 de 2 ejercicios resueltos');
  expect(screen.queryByRole('button', { name: /^Completar serie/ })).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Elegir otro ejercicio' }));
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  const labels = ['Press de banca, 2 de 2 series, Hecho', 'Aperturas, 1 serie, Pendiente'];
  await waitFor(() => expect(exerciseLabels()).toEqual(labels));
  expect(progressLabel()).toBe('Progreso: 1 de 2 ejercicios resueltos');

  await reopenApp();
  await screen.findByRole('button', { name: 'Continuar entrenamiento' });
  expect(progressLabel()).toBe('Progreso: 1 de 2 ejercicios resueltos');
  await continueWorkout();
  expect(exerciseLabels()).toEqual(labels);
});

it('changes the weight in steps of 2.5 and the reps one by one', async () => {
  await openAppWithRoutine('Rutina A', [
    { name: 'Press de banca', sets: [{ reps: '2', weight: '20,1' }, { reps: '10' }] },
  ]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  await press('Más kg');
  await press('Más reps');
  expect(setValues()).toMatchObject({ reps: '3', weight: '22,6' });
  await press('Menos kg');
  await press('Menos kg');
  await press('Menos reps');
  await press('Menos reps');
  expect(setValues()).toMatchObject({ reps: '1', weight: '17,6' });
  await press('Menos reps');
  expect(setValues()).toMatchObject({ reps: '1' });

  await fireEvent.changeText(weightInput(), '2,5');
  await press('Menos kg');
  expect(setValues()).toMatchObject({ weight: '' });
  await press('Menos kg');
  expect(setValues()).toMatchObject({ weight: '' });
  await press('Más kg');
  expect(setValues()).toMatchObject({ weight: '2,5' });

  await fireEvent.changeText(weightInput(), '999');
  await fireEvent.changeText(repsInput(), '999');
  await press('Más kg');
  await press('Más reps');
  expect(setValues()).toMatchObject({ reps: '999', weight: '999,99' });
});

it('completes a set without weight', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  await completeSet(1, { weight: '' });

  const labels = ['Serie 1, 12 reps, Hecha', 'Serie 2, 10 reps × 25 kg, Ahora'];
  await waitFor(() => expect(setLabels()).toEqual(labels));
  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(labels);
});

it('does not complete a set with invalid reps or weight', async () => {
  const repsError = 'Escribe repeticiones entre 1 y 999.';
  const weightError = 'Escribe un peso entre 0,01 y 999,99, o déjalo vacío.';
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  for (const reps of ['', '0', '1000', '8,5']) {
    await completeSet(1, { reps });
    expect(await screen.findByText(repsError)).toBeOnTheScreen();
    await fireEvent.changeText(repsInput(), '12');
    await waitFor(() => expect(screen.queryByText(repsError)).not.toBeOnTheScreen());
  }
  for (const weight of ['0', '1000', '20,555', 'veinte']) {
    await completeSet(1, { weight });
    expect(await screen.findByText(weightError)).toBeOnTheScreen();
    await fireEvent.changeText(weightInput(), '20');
    await waitFor(() => expect(screen.queryByText(weightError)).not.toBeOnTheScreen());
  }

  await reopenWorkout();
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('keeps the values when the set cannot be saved', async () => {
  const saveError = 'No se pudo guardar la serie. Inténtalo de nuevo.';
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  runOnDatabase(`
    CREATE TRIGGER reject_sets BEFORE UPDATE ON workout_sets
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await completeSet(1, { reps: '11', weight: '22,5' });

  expect(await screen.findByText(saveError)).toBeOnTheScreen();
  expect(setValues()).toEqual({ reps: '11', weight: '22,5', weightUnit: 'kg' });
  expect(setLabels()[0]).toBe('Serie 1, 12 reps × 20 kg, Ahora');

  runOnDatabase('DROP TRIGGER reject_sets');
  await completeSet(1);
  await waitFor(() => expect(setLabels()[0]).toBe('Serie 1, 11 reps × 22,5 kg, Hecha'));
  expect(screen.queryByText(saveError)).not.toBeOnTheScreen();
});

it('shows the summary of a workout with every exercise done', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1);
  await completeSet(2);
  await press('Elegir otro ejercicio');
  await openExercise('Aperturas');
  await completeSet(1);
  await press('Elegir otro ejercicio');
  await screen.findByRole('button', { name: 'Aperturas, 1 de 1 serie, Hecho' });

  jest.setSystemTime(new Date(2026, 11, 28, 10, 48, 20));
  await press('Finalizar entrenamiento');

  expect(await screen.findByRole('header', { name: 'Rutina A terminada' })).toBeOnTheScreen();
  expect(screen.getByText('48:20')).toBeOnTheScreen();
  expect(screen.getByText('Duración total, hoy lunes 28')).toBeOnTheScreen();
  expect(progressLabel()).toBe('Progreso: 2 de 2 ejercicios resueltos');
  expect(screen.getByLabelText('2 ejercicios completados')).toBeOnTheScreen();
  expect(screen.getByLabelText('3 series realizadas')).toBeOnTheScreen();
  expect(screen.queryByLabelText(/sin completar$/)).not.toBeOnTheScreen();
  expect(screen.queryByText(OFFLINE_NOTICE)).not.toBeOnTheScreen();
  expect(screen.queryByText(PENDING_NOTICE)).not.toBeOnTheScreen();

  await press('Listo');
  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(router.canGoBack()).toBe(false);
});

it('asks before finishing with pending exercises', async () => {
  const dips: ExerciseValues = { name: 'Fondos', sets: [{ reps: '8' }] };
  await openAppWithRoutine('Rutina A', [benchPress, flyes, dips]);
  await startWorkout('Rutina A');

  await press('Finalizar entrenamiento');
  await expectQuestion('Hay 3 ejercicios sin empezar. Se guardará lo que ya hiciste.');
  await press('Seguir entrenando');

  await openExercise('Press de banca');
  await completeSet(1);
  await screen.findByRole('button', { name: 'Completar serie 2' });
  await press('Finalizar');
  await expectQuestion(
    'Press de banca quedó a medias y hay 2 ejercicios sin empezar. Se guardará lo que ya hiciste.',
  );
  await confirmFinish();

  expect(await screen.findByRole('header', { name: 'Rutina A terminada' })).toBeOnTheScreen();
  expect(screen.getByLabelText('0 ejercicios completados')).toBeOnTheScreen();
  expect(screen.getByLabelText('3 ejercicios sin completar')).toBeOnTheScreen();
  expect(screen.getByLabelText('1 serie realizada')).toBeOnTheScreen();
  await press('Listo');
  expect(await screen.findByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
  expect(router.canGoBack()).toBe(false);
});

it('keeps training when the finish is not confirmed', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1);
  await screen.findByRole('button', { name: 'Completar serie 2' });
  await fireEvent.changeText(repsInput(), '9');

  await press('Finalizar');
  await expectQuestion('Press de banca quedó a medias. Se guardará lo que ya hiciste.');
  await press('Seguir entrenando');

  expect(screen.queryByText('¿Finalizar con ejercicios pendientes?')).not.toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
  expect(setValues()).toMatchObject({ reps: '9' });
  await reopenWorkout();
  expect(exerciseLabels()).toEqual(['Press de banca, 1 de 2 series, En curso']);
});

it('counts the time while the app was closed', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await startWorkout('Rutina A');
  await screen.unmount();

  jest.setSystemTime(new Date(2026, 11, 28, 10, 12, 40));
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('En curso, 12:40')).toBeOnTheScreen();
  await continueWorkout();
  expect(screen.getByText('12:40')).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(screen.getByText('12:40')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(20_000));
  expect(screen.getByText('13:00')).toBeOnTheScreen();

  await press('Finalizar');
  await confirmFinish();
  await screen.findByRole('header', { name: 'Rutina A terminada' });
  expect(screen.getByText('13:00')).toBeOnTheScreen();
});

it('shows the hours of a long workout', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await startWorkout('Rutina A');
  await screen.unmount();

  jest.setSystemTime(new Date(2026, 11, 28, 11, 5, 9));
  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByText('En curso, 1:05:09')).toBeOnTheScreen();
  await continueWorkout();
  await press('Finalizar entrenamiento');
  await confirmFinish();

  await screen.findByRole('header', { name: 'Rutina A terminada' });
  expect(screen.getByText('1:05:09')).toBeOnTheScreen();
});

it('allows a new workout after finishing', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1);
  await screen.findByRole('button', { name: 'Completar serie 2' });
  await press('Finalizar');
  await confirmFinish();
  await press('Listo');

  await startWorkout('Rutina A');

  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
  await reopenWorkout();
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('does not change the routine', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1, { reps: '5', weight: '50' });
  await screen.findByRole('button', { name: 'Completar serie 2' });
  await press('Finalizar');
  await confirmFinish();
  await press('Listo');

  expect(await screen.findByText('1 ejercicio, 2 series')).toBeOnTheScreen();
  await openEditor('Rutina A');
  await openExerciseEditor(benchPress);
  expect(plannedSets()).toEqual([
    ['12', '20'],
    ['10', '25'],
  ]);
});

it('keeps the workout in progress when finishing fails', async () => {
  const finishError = 'No se pudo finalizar el entrenamiento. Inténtalo de nuevo.';
  await openAppWithRoutine('Rutina A', [flyes]);
  await startWorkout('Rutina A');
  runOnDatabase(`
    CREATE TRIGGER reject_finish BEFORE UPDATE ON workouts
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await press('Finalizar entrenamiento');
  await confirmFinish();
  expect(await screen.findByText(finishError)).toBeOnTheScreen();
  await press('Seguir entrenando');
  expect(screen.queryByText(finishError)).not.toBeOnTheScreen();

  await openExercise('Aperturas');
  await completeSet(1);
  await screen.findByRole('button', { name: 'Elegir otro ejercicio' });
  await press('Finalizar');
  expect(await screen.findByText(finishError)).toBeOnTheScreen();
  await returnToExercises();
  await screen.findByRole('button', { name: 'Aperturas, 1 de 1 serie, Hecho' });
  await press('Finalizar entrenamiento');
  expect(await screen.findByText(finishError)).toBeOnTheScreen();

  await reopenWorkout();
  expect(exerciseLabels()).toEqual(['Aperturas, 1 de 1 serie, Hecho']);
  runOnDatabase('DROP TRIGGER reject_finish');
  await press('Finalizar entrenamiento');
  expect(await screen.findByRole('header', { name: 'Rutina A terminada' })).toBeOnTheScreen();
});

it('shows an error and a retry when the workout cannot be loaded', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await press('Volver');
  await screen.findByRole('button', { name: 'Continuar entrenamiento' });

  hideWorkoutSets();
  await press('Continuar entrenamiento');
  await expectLoadErrorAndRetry();
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);

  hideWorkoutSets();
  await fireEvent.press(screen.getByRole('button', { name: /^Press de banca, / }));
  await expectLoadErrorAndRetry();
  expect(await screen.findByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
  expect(setLabels()).toHaveLength(2);

  hideWorkoutSets();
  await press('Finalizar');
  await confirmFinish();
  await expectLoadErrorAndRetry();
  expect(await screen.findByRole('header', { name: 'Rutina A terminada' })).toBeOnTheScreen();
});

it('ignores a second press right after completing a set', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  await fireEvent.press(screen.getByRole('button', { name: 'Completar serie 1' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Completar serie 2' }));
  await act(async () => jest.advanceTimersByTimeAsync(300));
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 20 kg, Hecha',
    'Serie 2, 10 reps × 25 kg, Ahora',
  ]);
  await press('Más reps');
  expect(setValues()).toMatchObject({ reps: '11' });

  await act(async () => jest.advanceTimersByTimeAsync(500));
  await press('Completar serie 2');
  await press('Elegir otro ejercicio');
  await act(async () => jest.advanceTimersByTimeAsync(300));
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
  expect(setLabels()[1]).toBe('Serie 2, 11 reps × 25 kg, Hecha');

  await act(async () => jest.advanceTimersByTimeAsync(500));
  await press('Elegir otro ejercicio');
  expect(await screen.findByRole('header', { name: 'Elige un ejercicio' })).toBeOnTheScreen();
});

it('shows no error when the button is pressed again before the list reloads', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  const startButton = await screen.findByRole('button', { name: 'Iniciar Rutina A' });

  // Only the six queries that save the workout run: its row, and its exercise with two sets.
  const resumeQueries = pauseQueries({ after: 6 });
  await fireEvent.press(startButton);
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(screen.queryByRole('header', { name: 'Tus rutinas' })).not.toBeOnTheScreen();
  await fireEvent.press(startButton);
  await act(async () => resumeQueries());
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  await press('Volver');

  expect(await screen.findByRole('button', { name: 'Continuar entrenamiento' })).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(screen.queryByText(/^No se pudo iniciar el entrenamiento/)).not.toBeOnTheScreen();

  await continueWorkout();
  await press('Finalizar entrenamiento');
  await confirmFinish();
  await press('Listo');
  await startWorkout('Rutina A');
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('does not ask before finishing while the last set is being saved', async () => {
  const question = '¿Finalizar con ejercicios pendientes?';
  await openAppWithRoutine('Rutina A', [flyes]);
  await startWorkout('Rutina A');
  await openExercise('Aperturas');

  const resumeQueries = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Completar serie 1' }));
  await press('Finalizar');
  expect(screen.queryByText(question)).not.toBeOnTheScreen();
  await act(async () => resumeQueries());

  expect(await screen.findByRole('button', { name: 'Elegir otro ejercicio' })).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(screen.queryByText(question)).not.toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Aperturas' })).toBeOnTheScreen();

  await press('Finalizar');
  expect(await screen.findByRole('header', { name: 'Rutina A terminada' })).toBeOnTheScreen();
});

it('leaves removed exercises and sets out of the routine and its workout', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  await openEditor('Rutina A');
  await openExerciseEditor(benchPress);
  await press('Quitar serie 1');
  await press('Listo');
  await openExerciseEditor(flyes);
  await press('Quitar ejercicio');
  await screen.findByRole('header', { name: 'Editar rutina' });
  await press('Volver');

  expect(await screen.findByText('1 ejercicio, 1 serie')).toBeOnTheScreen();
  await startWorkout('Rutina A');
  expect(exerciseLabels()).toEqual(['Press de banca, 1 serie, Pendiente']);
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(['Serie 1, 10 reps × 25 kg, Ahora']);
});

it('ignores changes to the sets while one is being saved', async () => {
  const threeSets = [...benchPress.sets, { reps: '8', weight: '30' }];
  await openAppWithRoutine('Rutina A', [{ ...benchPress, sets: threeSets }]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  const resumeQueries = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Completar serie 1' }));
  await fireEvent.changeText(repsInput(), '99');
  await press('Más kg');
  expect(setValues()).toMatchObject({ reps: '12', weight: '20' });
  await chooseSet(3);
  await act(async () => resumeQueries());

  await waitFor(() =>
    expect(setLabels()).toEqual([
      'Serie 1, 12 reps × 20 kg, Hecha',
      'Serie 2, 10 reps × 25 kg, Ahora',
      'Serie 3, 8 reps × 30 kg, Pendiente',
    ]),
  );
});

it('stays on the exercise until the set is saved', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  const resumeQueries = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Completar serie 1' }));
  await press('Volver');
  expect(screen.getByRole('header', { name: 'Press de banca' })).toBeOnTheScreen();
  await act(async () => resumeQueries());

  await screen.findByRole('button', { name: 'Completar serie 2' });
  await returnToExercises();
  await waitFor(() =>
    expect(exerciseLabels()).toEqual(['Press de banca, 1 de 2 series, En curso']),
  );
});

it('rejects a second workout in progress in the database', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');

  const insertAnotherWorkout = () =>
    runOnDatabase(`
      INSERT INTO workouts (id, routine_id, routine_name, started_at, created_at, updated_at)
        SELECT 'another', routine_id, routine_name, started_at, created_at, updated_at
        FROM workouts
    `);

  expect(insertAnotherWorkout).toThrow(/UNIQUE constraint failed: .*one_workout_in_progress/);
});

it('backs up a workout with its exercises and sets when it finishes', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  jest.setSystemTime(new Date('2026-12-28T10:00:00.000Z'));
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  jest.setSystemTime(new Date('2026-12-28T10:05:00.000Z'));
  await completeSet(1, { reps: '11', weight: '22,5' });
  await screen.findByRole('button', { name: 'Completar serie 2' });

  jest.setSystemTime(new Date('2026-12-28T10:48:20.000Z'));
  await press('Finalizar');
  await confirmFinish();
  await screen.findByRole('header', { name: 'Rutina A terminada' });

  await waitFor(() =>
    expect(serverWorkouts).toEqual([
      {
        id: expect.any(String),
        routine_id: serverRoutines[0].id,
        routine_name: 'Rutina A',
        started_at: expect.stringMatching(/^2026-12-28T10:00:0/),
        finished_at: expect.stringMatching(/^2026-12-28T10:48:2/),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
      },
    ]),
  );
  const [benchPressId, flyesId] = ['Press de banca', 'Aperturas'].map(
    (exerciseName) => serverExercises.find(({ name }) => name === exerciseName)!.id,
  );
  const dates = { created_at: expect.any(String), updated_at: expect.any(String) };
  expect(serverWorkoutExercises).toHaveLength(2);
  expect(serverWorkoutExercises).toEqual(
    expect.arrayContaining([
      {
        ...dates,
        id: expect.any(String),
        workout_id: serverWorkouts[0].id,
        exercise_id: benchPressId,
        name: 'Press de banca',
        type: 'reps',
        position: 1,
      },
      {
        ...dates,
        id: expect.any(String),
        workout_id: serverWorkouts[0].id,
        exercise_id: flyesId,
        name: 'Aperturas',
        type: 'reps',
        position: 2,
      },
    ]),
  );
  const [benchPressCopyId, flyesCopyId] = [benchPressId, flyesId].map(
    (exerciseId) =>
      serverWorkoutExercises.find(({ exercise_id: savedId }) => savedId === exerciseId)!.id,
  );
  const notDone = {
    reps: null,
    duration_seconds: null,
    weight: null,
    completed_at: null,
    corrected_at: null,
  };
  expect(serverWorkoutSets).toHaveLength(3);
  expect(serverWorkoutSets).toEqual(
    expect.arrayContaining([
      {
        ...dates,
        id: expect.any(String),
        workout_exercise_id: benchPressCopyId,
        position: 1,
        planned_reps: 12,
        planned_duration_seconds: null,
        is_to_failure: false,
        planned_weight: 20,
        weight_unit: 'kg',
        reps: 11,
        duration_seconds: null,
        weight: 22.5,
        completed_at: expect.stringMatching(/^2026-12-28T10:05:0/),
        corrected_at: null,
      },
      {
        ...dates,
        ...notDone,
        id: expect.any(String),
        workout_exercise_id: benchPressCopyId,
        position: 2,
        planned_reps: 10,
        planned_duration_seconds: null,
        is_to_failure: false,
        planned_weight: 25,
        weight_unit: 'kg',
      },
      {
        ...dates,
        ...notDone,
        id: expect.any(String),
        workout_exercise_id: flyesCopyId,
        position: 1,
        planned_reps: 15,
        planned_duration_seconds: null,
        is_to_failure: false,
        planned_weight: null,
        weight_unit: 'kg',
      },
    ]),
  );
});

it('does not upload a workout in progress', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1);
  await returnToExercises();
  await press('Volver');

  await createRoutine('Rutina B', [flyes]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(3));
  await returnToApp();

  expect(listWorkoutUploads()).toEqual([]);
  expect(screen.queryByText(PENDING_NOTICE)).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Continuar entrenamiento' })).toBeOnTheScreen();
});

it('backs up a workout finished offline once when the connection returns', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());
  await finishWithPendingExercises();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(serverWorkouts).toEqual([]);
  const failedUploads = listWorkoutUploads().length;

  recoverRequests();
  await act(async () => reconnectNetwork());

  await waitFor(() => expect(serverWorkouts).toHaveLength(1));
  expect(serverWorkoutExercises).toHaveLength(1);
  expect(serverWorkoutSets).toHaveLength(2);
  await returnToApp();
  expect(listWorkoutUploads()).toHaveLength(failedUploads + 1);
});

it('does not duplicate a workout when the reply to its upload was lost', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  const recoverReplies = loseReplies();
  await finishWithPendingExercises();
  await waitFor(() => expect(serverWorkouts).toHaveLength(1));

  recoverReplies();
  await returnToApp();

  await waitFor(() => expect(listWorkoutUploads()).toHaveLength(2));
  expect(serverWorkouts).toHaveLength(1);
  expect(serverWorkoutExercises).toHaveLength(1);
  expect(serverWorkoutSets).toHaveLength(2);
  await returnToApp();
  expect(listWorkoutUploads()).toHaveLength(2);
});

it('keeps the workout in progress when it cannot be added to the outbox', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  // The last rows to be added, so the previous ones must be undone too.
  runOnDatabase(`
    CREATE TRIGGER reject_entries BEFORE INSERT ON outbox WHEN new.table_name = 'workout_sets'
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await press('Finalizar entrenamiento');
  await confirmFinish();

  expect(
    await screen.findByText('No se pudo finalizar el entrenamiento. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  await reopenWorkout();
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
  await returnToApp();
  expect(listWorkoutUploads()).toEqual([]);

  runOnDatabase('DROP TRIGGER reject_entries');
  await finishWithPendingExercises();
  await waitFor(() => expect(serverWorkouts).toHaveLength(1));
  expect(serverWorkoutSets).toHaveLength(2);
});

it('backs up workouts finished before this version', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  const recoverRequests = loseConnection();
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1, { reps: '11', weight: '22,5' });
  await returnToExercises();
  await finishWithPendingExercises();
  await press('Listo');
  await startWorkout('Rutina A');
  await finishWithPendingExercises();
  await screen.unmount();
  returnToVersionWithoutBackup();
  recoverRequests();

  await renderRouter('./app', { initialUrl: '/' });

  await waitFor(() => expect(serverWorkouts).toHaveLength(2));
  expect(serverWorkoutExercises).toHaveLength(2);
  expect(serverWorkoutSets).toHaveLength(4);
  expect(serverWorkoutSets.filter(({ completed_at: completedAt }) => completedAt)).toEqual([
    expect.objectContaining({ planned_reps: 12, planned_weight: 20, reps: 11, weight: 22.5 }),
  ]);
  const uploads = listWorkoutUploads();
  await returnToApp();
  expect(listWorkoutUploads()).toEqual(uploads);
});

it('keeps a workout in progress when updating and backs it up when it finishes', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  const recoverRequests = loseConnection();
  await startWorkout('Rutina A');
  await finishWithPendingExercises();
  await press('Listo');
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1);
  await screen.unmount();
  returnToVersionWithoutBackup();
  recoverRequests();

  await renderRouter('./app', { initialUrl: '/' });

  await waitFor(() => expect(serverWorkouts).toHaveLength(1));
  expect(serverWorkoutSets).toHaveLength(2);
  await continueWorkout();
  expect(exerciseLabels()).toEqual(['Press de banca, 1 de 2 series, En curso']);

  await finishWithPendingExercises();
  await waitFor(() => expect(serverWorkouts).toHaveLength(2));
  expect(serverWorkoutExercises).toHaveLength(2);
  expect(serverWorkoutSets).toHaveLength(4);
});

it('recovers a finished workout on another device', async () => {
  const benchPressInPounds: ExerciseValues = { ...benchPress, weightUnit: 'lb' };
  await openAppWithRoutine('Rutina A', [benchPressInPounds, flyes]);
  jest.setSystemTime(new Date('2026-12-28T10:00:00.000Z'));
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1, { reps: '11', weight: '22,5' });
  await returnToExercises();
  jest.setSystemTime(new Date('2026-12-28T10:48:20.500Z'));
  await finishWithPendingExercises();
  await waitFor(() => expect(serverWorkouts).toHaveLength(1));
  const [{ id }] = serverWorkouts;

  await signInOnAnotherDevice();
  await screen.findByText('Rutina A');
  await openLink(`/workouts/${id}/summary`);

  expect(await screen.findByRole('header', { name: 'Rutina A terminada' })).toBeOnTheScreen();
  expect(screen.getByText(/^48:(19|20)$/)).toBeOnTheScreen();
  expect(screen.getByLabelText('2 ejercicios sin completar')).toBeOnTheScreen();
  expect(screen.getByLabelText('1 serie realizada')).toBeOnTheScreen();
  await openLink(`/workouts/${id}`);
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  expect(exerciseLabels()).toEqual([
    'Press de banca, 1 de 2 series, En curso',
    'Aperturas, 1 serie, Pendiente',
  ]);
  await openExercise('Press de banca');
  expect(setLabels()).toEqual([
    'Serie 1, 11 reps × 22,5 lb, Hecha',
    'Serie 2, 10 reps × 25 lb, Ahora',
  ]);
  // No screen shows the planned values of a completed set, nor the exact dates.
  expect(
    readFromDatabase(`
      SELECT position, planned_reps, planned_weight, weight_unit, reps, weight,
        julianday(completed_at) BETWEEN julianday('2026-12-28T10:00:00Z')
          AND julianday('2026-12-28T10:00:20Z') AS has_date
      FROM workout_sets WHERE weight_unit = 'lb' ORDER BY position
    `),
  ).toEqual([
    {
      position: 1,
      planned_reps: 12,
      planned_weight: 20,
      weight_unit: 'lb',
      reps: 11,
      weight: 22.5,
      has_date: 1,
    },
    {
      position: 2,
      planned_reps: 10,
      planned_weight: 25,
      weight_unit: 'lb',
      reps: null,
      weight: null,
      has_date: null,
    },
  ]);
});

it('downloads a workout finished on another device', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(2));
  await returnToApp();

  backUpWorkoutElsewhere();
  await returnToApp();
  await openLink('/workouts/10/summary');

  await expectSummaryOfWorkoutFromElsewhere();
});

it('keeps the workout in progress when others are downloaded', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1);
  await returnToExercises();
  await press('Volver');
  await screen.findByRole('button', { name: 'Continuar entrenamiento' });

  backUpWorkoutElsewhere();
  await returnToApp();

  await continueWorkout();
  expect(screen.getByRole('header', { name: 'Rutina A' })).toBeOnTheScreen();
  expect(exerciseLabels()).toEqual(['Press de banca, 1 de 2 series, En curso']);
  await openLink('/workouts/10/summary');
  await expectSummaryOfWorkoutFromElsewhere();
});

it('downloads workouts uploaded before this device was updated', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await waitFor(() => expect(serverPlannedSets).toHaveLength(2));
  backUpWorkoutElsewhere();
  serverRoutines.push({ ...serverRoutines[0], id: '20', name: 'Rutina B' });
  await returnToApp();
  await screen.findByText('Rutina B');
  await screen.unmount();
  // Its cursor is after the workout, which the previous version did not ask for.
  runOnDatabase('DELETE FROM workout_sets; DELETE FROM workout_exercises; DELETE FROM workouts;');
  returnToVersionWithoutBackup();

  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina B');
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  await openLink('/workouts/10/summary');

  await expectSummaryOfWorkoutFromElsewhere();
});

it('shows in the summary that there is no connection until it returns', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());

  await finishWithPendingExercises();
  expect(await screen.findByText(OFFLINE_NOTICE)).toBeOnTheScreen();
  expect(screen.queryByText(PENDING_NOTICE)).not.toBeOnTheScreen();

  recoverRequests();
  await act(async () => reconnectNetwork());
  await waitFor(() => expect(serverWorkouts).toHaveLength(1));
  await waitFor(() => expect(screen.queryByText(PENDING_NOTICE)).not.toBeOnTheScreen());
  expect(screen.queryByText(OFFLINE_NOTICE)).not.toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Rutina A terminada' })).toBeOnTheScreen();
});

it('shows in the summary that changes are pending until they are backed up', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  const recoverRequests = loseConnection();

  await finishWithPendingExercises();
  expect(await screen.findByText(PENDING_NOTICE)).toBeOnTheScreen();
  expect(screen.queryByText(OFFLINE_NOTICE)).not.toBeOnTheScreen();

  recoverRequests();
  await returnToApp();
  await waitFor(() => expect(screen.queryByText(PENDING_NOTICE)).not.toBeOnTheScreen());
  expect(serverWorkouts).toHaveLength(1);
  expect(screen.getByRole('header', { name: 'Rutina A terminada' })).toBeOnTheScreen();
});

it('takes the finished version of a workout that a restored device still has in progress', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await press('Volver');
  await screen.findByRole('button', { name: 'Continuar entrenamiento' });

  backUpFinishedVersion();
  Object.assign(serverWorkoutExercises[0], { name: 'Press inclinado' });
  await returnToApp();

  expect(await screen.findByRole('button', { name: 'Iniciar Rutina A' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Continuar entrenamiento' })).not.toBeOnTheScreen();
  await openLink(`/workouts/${serverWorkouts[0].id}/summary`);
  await screen.findByRole('header', { name: 'Rutina A terminada' });
  expect(screen.getByLabelText('1 ejercicio completado')).toBeOnTheScreen();
  expect(screen.getByLabelText('2 series realizadas')).toBeOnTheScreen();
  await openLink(`/workouts/${serverWorkouts[0].id}`);
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  expect(exerciseLabels()).toEqual(['Press inclinado, 2 de 2 series, Hecho']);
  await press('Volver');
  await press('Listo');
  await startWorkout('Rutina A');
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('takes the finished version of a workout that a restored device finished again', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());
  backUpFinishedVersion();
  await openExercise('Press de banca');
  await completeSet(1, { reps: '5', weight: '50' });
  await returnToExercises();
  await finishWithPendingExercises();
  await press('Listo');

  recoverRequests();
  await act(async () => reconnectNetwork());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  const [{ id }] = serverWorkouts;
  await openLink(`/workouts/${id}/summary`);
  await screen.findByRole('header', { name: 'Rutina A terminada' });
  expect(screen.getByText('30:15')).toBeOnTheScreen();
  expect(screen.getByLabelText('2 series realizadas')).toBeOnTheScreen();
  await openLink(`/workouts/${id}`);
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  await openExercise('Press de banca');
  expect(setLabels()).toEqual([
    'Serie 1, 9 reps × 42,5 kg, Hecha',
    'Serie 2, 9 reps × 42,5 kg, Hecha',
  ]);
  expect(serverWorkouts).toHaveLength(1);
  expect(serverWorkouts[0].finished_at).toBe('2026-12-27T18:30:15.000Z');
  expect(serverWorkoutSets).toEqual([
    expect.objectContaining({ position: 1, reps: 9, weight: 42.5 }),
    expect.objectContaining({ position: 2, reps: 9, weight: 42.5 }),
  ]);
});

it('does not change a set of a finished workout', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await finishWithPendingExercises();
  await waitFor(() => expect(serverWorkouts).toHaveLength(1));
  await openLink(`/workouts/${serverWorkouts[0].id}`);
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  await openExercise('Press de banca');

  await completeSet(1, { reps: '11', weight: '22,5' });

  expect(
    await screen.findByText('No se pudo guardar la serie. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  await returnToExercises();
  expect(exerciseLabels()).toEqual(['Press de banca, 2 series, Pendiente']);
});

it('updates an open workout when its finished version is downloaded', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  backUpFinishedVersion();
  await returnToApp();

  await waitFor(() =>
    expect(setLabels()).toEqual([
      'Serie 1, 9 reps × 42,5 kg, Hecha',
      'Serie 2, 9 reps × 42,5 kg, Hecha',
    ]),
  );
  expect(screen.queryByRole('button', { name: /^Completar serie/ })).not.toBeOnTheScreen();
});

it('keeps the value being written in a set when a download arrives', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(), '9');
  await fireEvent.changeText(weightInput(), '22,5');

  backUpWorkoutElsewhere();
  await returnToApp();

  expect(readFromDatabase("SELECT id FROM workouts WHERE id = '10'")).toHaveLength(1);
  expect(setValues()).toEqual({ reps: '9', weight: '22,5', weightUnit: 'kg' });
  await completeSet(1);
  await waitFor(() => expect(setLabels()[0]).toBe('Serie 1, 9 reps × 22,5 kg, Hecha'));
});

it('shows what was done last time in the same set', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1, { reps: '11', weight: '22,5' });
  await completeSet(2, { reps: '1', weight: '' });
  await returnToExercises();
  await press('Finalizar entrenamiento');
  await press('Listo');

  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  expect(await screen.findByText('Última vez: 11 reps × 22,5 kg')).toBeOnTheScreen();
  expect(setValues()).toEqual({ reps: '12', weight: '20', weightUnit: 'kg' });
  await completeSet(1);
  expect(await screen.findByText('Última vez: 1 rep')).toBeOnTheScreen();
  expect(setValues()).toEqual({ reps: '10', weight: '25', weightUnit: 'kg' });
  await completeSet(2);
  await screen.findByRole('button', { name: 'Elegir otro ejercicio' });
  expect(screen.queryByText(/^Última vez/)).not.toBeOnTheScreen();
});

it('skips workouts where the exercise was not done', async () => {
  await openAppWithRoutine('Rutina A', [flyes]);
  await startWorkout('Rutina A');
  await openExercise('Aperturas');
  await completeSet(1, { reps: '13' });
  await returnToExercises();
  await press('Finalizar entrenamiento');
  await press('Listo');
  await startWorkout('Rutina A');
  await finishWithPendingExercises();
  await press('Listo');

  await startWorkout('Rutina A');
  await openExercise('Aperturas');

  expect(await screen.findByText('Última vez: 13 reps')).toBeOnTheScreen();
});

it('shows nothing when the set has no previous result', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(screen.queryByText(/^Última vez/)).not.toBeOnTheScreen();
  await completeSet(1);
  await completeSet(2);
  await returnToExercises();
  await press('Finalizar entrenamiento');
  await press('Listo');
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1, { reps: '11' });
  await returnToExercises();
  await finishWithPendingExercises();
  await press('Listo');

  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  expect(await screen.findByText('Última vez: 11 reps × 20 kg')).toBeOnTheScreen();
  await chooseSet(2);
  expect(screen.queryByText(/^Última vez/)).not.toBeOnTheScreen();
});

it('keeps the unit used last time', async () => {
  await openAppWithRoutine('Rutina A', [{ ...benchPress, weightUnit: 'lb' }]);
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1, { reps: '11', weight: '45' });
  await returnToExercises();
  await finishWithPendingExercises();
  await press('Listo');
  await openEditor('Rutina A');
  await openExerciseEditor(benchPress);
  await fireEvent.press(screen.getByRole('radio', { name: 'kg' }));
  await press('Listo');
  await screen.findByRole('header', { name: 'Editar rutina' });
  await press('Volver');

  await startWorkout('Rutina A');
  await openExercise('Press de banca');

  expect(await screen.findByText('Última vez: 11 reps × 45 lb')).toBeOnTheScreen();
  expect(setValues()).toEqual({ reps: '12', weight: '20', weightUnit: 'kg' });
});

it('updates the last result when a later workout is downloaded', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  jest.setSystemTime(new Date('2026-12-28T13:00:00.000Z'));
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  await completeSet(1, { reps: '11', weight: '22,5' });
  await returnToExercises();
  await finishWithPendingExercises();
  await press('Listo');
  await startWorkout('Rutina A');
  await openExercise('Press de banca');
  expect(await screen.findByText('Última vez: 11 reps × 22,5 kg')).toBeOnTheScreen();

  backUpWorkoutElsewhere();
  // One hour after the local one, although as text it goes before.
  Object.assign(serverWorkouts.at(-1)!, { finished_at: '2026-12-28T08:00:00-06:00' });
  await returnToApp();

  expect(await screen.findByText('Última vez: 8 reps × 40 kg')).toBeOnTheScreen();
  expect(setValues()).toEqual({ reps: '12', weight: '20', weightUnit: 'kg' });
});

it('shows the date in the summary of a workout from another day', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await startWorkout('Rutina A');
  await finishWithPendingExercises();
  expect(screen.getByText('Duración total, hoy lunes 28')).toBeOnTheScreen();
  await waitFor(() => expect(serverWorkouts).toHaveLength(1));
  const summary: Href = `/workouts/${serverWorkouts[0].id}/summary`;
  await press('Listo');

  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await openLink(summary);
  expect(await screen.findByText('Duración total, lunes 28 de diciembre')).toBeOnTheScreen();
  await press('Listo');

  jest.setSystemTime(new Date(2027, 11, 28, 10, 0, 0));
  await openLink(summary);
  expect(
    await screen.findByText('Duración total, lunes 28 de diciembre de 2026'),
  ).toBeOnTheScreen();
});

/** Leaves the device as the version without workouts did, with a routine already backed up. */
function startWithPreviousVersion() {
  const date = '2026-01-01T00:00:00.000Z';
  runOnDatabase(`
    CREATE TABLE routines (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1,
      deleted_at TEXT
    );
    CREATE TABLE recoveries (
      completed_at TEXT NOT NULL,
      last_server_seq INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      row_id TEXT NOT NULL,
      table_name TEXT NOT NULL DEFAULT 'routines'
    );
    CREATE TABLE exercises (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE routine_exercises (
      id TEXT PRIMARY KEY NOT NULL,
      routine_id TEXT NOT NULL REFERENCES routines (id),
      exercise_id TEXT NOT NULL REFERENCES exercises (id),
      position INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX routine_exercises_by_routine ON routine_exercises (routine_id, position);
    CREATE TABLE planned_sets (
      id TEXT PRIMARY KEY NOT NULL,
      routine_exercise_id TEXT NOT NULL REFERENCES routine_exercises (id),
      position INTEGER NOT NULL,
      reps INTEGER NOT NULL,
      weight REAL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      weight_unit TEXT NOT NULL DEFAULT 'kg'
    );
    CREATE INDEX planned_sets_by_exercise ON planned_sets (routine_exercise_id, position);
    INSERT INTO recoveries (completed_at) VALUES ('${date}');
    INSERT INTO routines (id, name, created_at, updated_at)
      VALUES ('1', 'Rutina A', '${date}', '${date}');
    INSERT INTO exercises (id, name, created_at, updated_at)
      VALUES ('2', 'Press de banca', '${date}', '${date}');
    INSERT INTO routine_exercises (id, routine_id, exercise_id, position, created_at, updated_at)
      VALUES ('3', '1', '2', 1, '${date}', '${date}');
    INSERT INTO planned_sets
      (id, routine_exercise_id, position, reps, weight, created_at, updated_at) VALUES
      ('4', '3', 1, 12, 20, '${date}', '${date}'),
      ('5', '3', 2, 10, NULL, '${date}', '${date}');
    PRAGMA user_version = 9;
  `);
}

/** Leaves the device as the version that did workouts but did not back them up. */
function returnToVersionWithoutBackup() {
  returnToVersionWithoutRest();
  runOnDatabase(`
    DELETE FROM outbox WHERE table_name IN ('workouts', 'workout_exercises', 'workout_sets');
    ALTER TABLE workouts DROP COLUMN deleted_at;
    ALTER TABLE workout_sets DROP COLUMN corrected_at;
    ALTER TABLE workout_sets DROP COLUMN is_extra;
    PRAGMA user_version = 10;
  `);
}

async function openAppWithRoutine(name: string, exercises: ExerciseValues[]) {
  await renderRouter('./app', { initialUrl: '/' });
  await createRoutine(name, exercises);
}

async function createRoutine(name: string, exercises: ExerciseValues[]) {
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  await openEditor(name);
  for (const exercise of exercises) await addExercise(exercise);
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Tus rutinas' });
}

async function openEditor(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: `Editar ${name}` }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await screen.findByDisplayValue(name);
}

async function addExercise({ name, weightUnit = 'kg', sets }: ExerciseValues) {
  await fireEvent.press(await screen.findByRole('button', { name: 'Agregar ejercicio' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear ejercicio nuevo' }));
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
  await screen.findByRole('header', { name });
  await fireEvent.press(screen.getByRole('radio', { name: weightUnit }));
  for (const [index, { reps, weight = '' }] of sets.entries()) {
    if (index > 0) await fireEvent.press(screen.getByRole('button', { name: 'Agregar serie' }));
    const position = index + 1;
    await fireEvent.changeText(screen.getByLabelText(`Repeticiones, serie ${position}`), reps);
    await fireEvent.changeText(
      screen.getByLabelText(`Peso en ${weightUnit}, serie ${position}`),
      weight,
    );
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
  await screen.findByRole('header', { name: 'Editar rutina' });
}

async function startWorkout(routineName: string) {
  await fireEvent.press(await screen.findByRole('button', { name: `Iniciar ${routineName}` }));
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** The name, sets and status of each exercise, from top to bottom. */
function exerciseLabels() {
  return screen
    .getAllByRole('button', { name: /, (Pendiente|En curso|Hecho)$/ })
    .map((exercise) => exercise.props.accessibilityLabel);
}

async function reopenApp() {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
}

async function reopenWorkout() {
  await reopenApp();
  await continueWorkout();
}

async function continueWorkout() {
  await fireEvent.press(await screen.findByRole('button', { name: 'Continuar entrenamiento' }));
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

async function openExerciseEditor({ name }: ExerciseValues) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('button', { name: 'Quitar ejercicio' });
}

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

async function returnToExercises() {
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

async function chooseSet(position: number) {
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^Serie ${position}, `) }));
}

/** The position, values and status of each set, from top to bottom. */
function setLabels() {
  return screen.getAllByLabelText(/^Serie \d+, /).map((set) => set.props.accessibilityLabel);
}

/** What the fields of the current set show. */
function setValues() {
  const [, weightUnit] = /^Peso en (kg|lb), /.exec(weightInput().props.accessibilityLabel)!;
  return { reps: repsInput().props.value, weight: weightInput().props.value, weightUnit };
}

function repsInput() {
  return screen.getByLabelText('Repeticiones, toca para escribir');
}

function weightInput() {
  return screen.getByLabelText(/^Peso en (kg|lb), toca para escribir$/);
}

/** Completes the current set, with other values than the planned ones if they are given. */
async function completeSet(position: number, { reps, weight }: Partial<SetValues> = {}) {
  if (reps !== undefined) await fireEvent.changeText(repsInput(), reps);
  if (weight !== undefined) await fireEvent.changeText(weightInput(), weight);
  await fireEvent.press(await screen.findByRole('button', { name: `Completar serie ${position}` }));
  // Right after saving, the main button ignores presses.
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

/** What the bar with one plate per exercise says. */
function progressLabel() {
  return screen.getByRole('img', { name: /^Progreso: / }).props.accessibilityLabel;
}

async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}

async function expectQuestion(message: string) {
  const title = '¿Finalizar con ejercicios pendientes?';
  expect(await screen.findByRole('header', { name: title })).toBeOnTheScreen();
  expect(screen.getByText(message)).toBeOnTheScreen();
}

/** The panel can repeat the label of the button that opened it, and is the last one on the screen. */
async function confirmFinish() {
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finalizar entrenamiento' }).at(-1)!);
}

/** Lets the sync that starts when returning end. */
async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

/** From the list of exercises. */
async function finishWithPendingExercises() {
  await press('Finalizar entrenamiento');
  await confirmFinish();
  await screen.findByRole('header', { name: / terminada$/ });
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

async function openLink(address: Href) {
  await act(async () => router.push(address));
}

/** Another device backs up a workout of the first routine and exercise, with one of its two sets. */
function backUpWorkoutElsewhere() {
  const dates = {
    created_at: '2026-12-27T18:00:00.000Z',
    updated_at: '2026-12-27T18:30:00.000Z',
  };
  const plannedSet = {
    ...dates,
    planned_reps: 8,
    planned_duration_seconds: null,
    is_to_failure: false,
    duration_seconds: null,
    planned_weight: 40,
    weight_unit: 'kg',
    corrected_at: null,
  };
  serverWorkouts.push({
    ...dates,
    id: '10',
    routine_id: serverRoutines[0].id,
    routine_name: 'Rutina de pierna',
    started_at: '2026-12-27T18:00:00.000Z',
    finished_at: '2026-12-27T18:30:15.000Z',
    deleted_at: null,
  });
  serverWorkoutExercises.push({
    ...dates,
    id: '11',
    workout_id: '10',
    exercise_id: serverExercises[0].id,
    name: 'Sentadilla',
    type: 'reps',
    position: 1,
  });
  serverWorkoutSets.push(
    {
      ...plannedSet,
      id: '12',
      workout_exercise_id: '11',
      position: 1,
      reps: 8,
      weight: 40,
      completed_at: '2026-12-27T18:10:00.000Z',
    },
    {
      ...plannedSet,
      id: '13',
      workout_exercise_id: '11',
      position: 2,
      reps: null,
      weight: null,
      completed_at: null,
    },
  );
}

/** The server has the workout of this device already finished, with every set done. */
function backUpFinishedVersion() {
  const [workout] = readFromDatabase('SELECT * FROM workouts') as typeof serverWorkouts;
  serverWorkouts.push({
    ...workout,
    started_at: '2026-12-27T18:00:00.000Z',
    finished_at: '2026-12-27T18:30:15.000Z',
  });
  serverWorkoutExercises.push(
    ...(readFromDatabase('SELECT * FROM workout_exercises') as typeof serverWorkoutExercises),
  );
  const sets = readWorkoutSets();
  const result = { reps: 9, weight: 42.5, completed_at: '2026-12-27T18:10:00.000Z' };
  serverWorkoutSets.push(...sets.map((set) => ({ ...set, ...result })));
}

async function expectSummaryOfWorkoutFromElsewhere() {
  expect(
    await screen.findByRole('header', { name: 'Rutina de pierna terminada' }),
  ).toBeOnTheScreen();
  expect(screen.getByText('30:15')).toBeOnTheScreen();
  expect(screen.getByLabelText('1 ejercicio sin completar')).toBeOnTheScreen();
  expect(screen.getByLabelText('1 serie realizada')).toBeOnTheScreen();
}

/** The reps and weight of each set in the editor of the routine. */
function plannedSets() {
  return screen
    .getAllByLabelText(/^Repeticiones, serie \d+$/)
    .map((reps, index) => [
      reps.props.value,
      screen.getByLabelText(`Peso en kg, serie ${index + 1}`).props.value,
    ]);
}

function hideWorkoutSets() {
  runOnDatabase('ALTER TABLE workout_sets RENAME TO unreachable_sets');
}

/** Retries after the sets can be read again. */
async function expectLoadErrorAndRetry() {
  const loadError = 'No se pudo cargar el entrenamiento.';
  expect(await screen.findByText(loadError)).toBeOnTheScreen();
  runOnDatabase('ALTER TABLE unreachable_sets RENAME TO workout_sets');
  await press('Reintentar');
  await waitFor(() => expect(screen.queryByText(loadError)).not.toBeOnTheScreen());
}
