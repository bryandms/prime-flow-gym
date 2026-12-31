import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { ScrollView, StyleSheet } from 'react-native';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, startWithNetwork } from '../test-support/network';
import { pauseQueries, runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import {
  countDownloads,
  loseConnection,
  pauseServer,
  serverExercises,
  serverRoutines,
  serverWorkoutExercises,
  serverWorkoutSets,
  serverWorkouts,
  startSupabaseServer,
} from '../test-support/supabase-server';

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

const NO_WORKOUTS = 'Aún no tienes entrenamientos.';
const RECOVERY_PROGRESS = 'Recuperando tus entrenamientos…';
const RECOVERY_ERROR = 'No se pudieron recuperar tus entrenamientos.';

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

it('sorts downloaded and local workouts by their real date', async () => {
  await openAppOnce();
  saveWorkouts([
    { routineName: 'Rutina local 1', finishedAt: '2026-12-28T11:00:00.000Z' },
    { routineName: 'Rutina local 2', finishedAt: '2026-12-28T13:00:00.500Z' },
  ]);
  // Postgres writes the date in the time zone of its session, so this one is at 12:00 in UTC.
  backUpWorkoutElsewhere({
    routineName: 'Rutina descargada 1',
    finishedAt: '2026-12-28T06:00:00-06:00',
  });
  backUpWorkoutElsewhere({
    routineName: 'Rutina descargada 2',
    finishedAt: '2025-12-31T12:00:00.000Z',
  });
  await reopenApp();

  await openHistory();

  expect(await workoutLabels()).toEqual([
    'Rutina local 2, lunes 28 de diciembre, 30 min, 1 serie',
    'Rutina descargada 1, lunes 28 de diciembre, 30 min, 1 serie',
    'Rutina local 1, lunes 28 de diciembre, 30 min, 1 serie',
    'Rutina descargada 2, miércoles 31 de diciembre de 2025, 30 min, 1 serie',
  ]);
  expect(monthsFromTopToBottom()).toEqual(['Diciembre 2026', 'Diciembre 2025']);
});

it('leaves the workout in progress out of the history', async () => {
  await openAppWithRoutine('Rutina A', [benchPress]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await startWorkout('Rutina A');
  await finishWithPendingExercises();
  await press('Listo');
  jest.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
  await startWorkout('Rutina A');
  await completeExercise(benchPress);
  await press('Volver');

  await openHistory();

  expect(await workoutLabels()).toEqual([
    expect.stringMatching(/^Rutina A, lunes 28 de diciembre, /),
  ]);
  await press('Entrenar');
  expect(await screen.findByRole('button', { name: 'Continuar entrenamiento' })).toBeOnTheScreen();
});

it('shows the history offline', async () => {
  await openAppOnce();
  saveWorkouts([{ routineName: 'Rutina A', finishedAt: '2026-12-28T12:00:00.000Z' }]);
  loseConnection();
  await act(async () => disconnectNetwork());
  await reopenApp();

  await openHistory();

  expect(await workoutLabels()).toEqual(['Rutina A, lunes 28 de diciembre, 30 min, 1 serie']);
});

it('loads more workouts when reaching the end', async () => {
  await openAppWithManyWorkouts();

  await openHistory();
  await screen.findByText('Rutina 45');
  const resumeQueries = pauseQueries();
  await scrollTo(1_300);
  expect(screen.getByText('Rutina 26')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina 25')).not.toBeOnTheScreen();
  await act(async () => resumeQueries());

  expect(await routineNamesInWholeList()).toEqual(routineNamesFromNewest(45));
});

it('keeps the loaded workouts when coming back from one', async () => {
  await openAppWithManyWorkouts();
  await openHistory();
  await screen.findByText('Rutina 45');
  await scrollTo(1_300);
  await scrollTo(2_500);

  await fireEvent.press(screen.getByRole('button', { name: /^Rutina 20, / }));
  await screen.findByText('Fondos');
  // Only the four queries that reload the list run, so it cannot load another page.
  const resumeQueries = pauseQueries({ after: 4 });
  await press('Volver');
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(screen.getByRole('button', { name: /^Rutina 20, / })).toBeOnTheScreen();
  await act(async () => resumeQueries());
});

it('shows a message when there are no workouts', async () => {
  await openAppOnce();

  await openHistory();

  expect(await screen.findByText(NO_WORKOUTS)).toBeOnTheScreen();
});

it('shows the progress of the first download', async () => {
  backUpWorkoutElsewhere({
    routineName: 'Rutina descargada',
    finishedAt: '2026-12-28T12:00:00.000Z',
  });
  const answerRequests = pauseServer();
  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByText('Recuperando tus rutinas…')).toBeOnTheScreen();
  await openHistory();

  expect(await screen.findByText(RECOVERY_PROGRESS)).toBeOnTheScreen();
  expect(screen.queryByText(NO_WORKOUTS)).not.toBeOnTheScreen();
  await act(async () => answerRequests());
  expect(await screen.findByText('Rutina descargada')).toBeOnTheScreen();
  expect(screen.queryByText(RECOVERY_PROGRESS)).not.toBeOnTheScreen();
  // Both tabs were waiting for the same download.
  expect(countDownloads()).toBe(1);

  await screen.unmount();
  forgetFirstDownload();
  const answerNewRequests = pauseServer();
  await renderRouter('./app', { initialUrl: '/' });
  await openHistory();
  expect(await screen.findByText(RECOVERY_PROGRESS)).toBeOnTheScreen();
  expect(screen.getByText('Rutina descargada')).toBeOnTheScreen();
  await act(async () => answerNewRequests());
  await waitFor(() => expect(screen.queryByText(RECOVERY_PROGRESS)).not.toBeOnTheScreen());
  expect(screen.getByText('Rutina descargada')).toBeOnTheScreen();
});

it('shows an error and a retry when the first download fails', async () => {
  backUpWorkoutElsewhere({
    routineName: 'Rutina descargada',
    finishedAt: '2026-12-28T12:00:00.000Z',
  });
  const recoverRequests = loseConnection();
  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
  await openHistory();

  expect(await screen.findByText(RECOVERY_ERROR)).toBeOnTheScreen();
  expect(screen.queryByText(NO_WORKOUTS)).not.toBeOnTheScreen();
  recoverRequests();
  const failedDownloads = countDownloads();
  await press('Reintentar');
  expect(await screen.findByText('Rutina descargada')).toBeOnTheScreen();
  expect(screen.queryByText(RECOVERY_ERROR)).not.toBeOnTheScreen();
  expect(countDownloads()).toBe(failedDownloads + 1);
  await press('Entrenar');
  expect(await screen.findByRole('button', { name: 'Editar Rutina' })).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();

  await screen.unmount();
  forgetFirstDownload();
  const recoverNewRequests = loseConnection();
  await renderRouter('./app', { initialUrl: '/' });
  await openHistory();
  expect(await screen.findByText(RECOVERY_ERROR)).toBeOnTheScreen();
  expect(screen.getByText('Rutina descargada')).toBeOnTheScreen();
  recoverNewRequests();
  await press('Reintentar');
  await waitFor(() => expect(screen.queryByText(RECOVERY_ERROR)).not.toBeOnTheScreen());
  expect(screen.getByText('Rutina descargada')).toBeOnTheScreen();
});

it('shows only one error under the history when the first download fails', async () => {
  const nextPageError = 'No se pudieron cargar más entrenamientos.';
  await openAppWithManyWorkouts();
  await screen.unmount();
  forgetFirstDownload();
  const recoverRequests = loseConnection();
  await renderRouter('./app', { initialUrl: '/' });
  await openHistory();
  expect(await screen.findByText(RECOVERY_ERROR)).toBeOnTheScreen();
  expect(screen.getByText('Rutina 45')).toBeOnTheScreen();

  hideWorkoutSets();
  await scrollTo(1_300);
  expect(screen.getByText(RECOVERY_ERROR)).toBeOnTheScreen();
  expect(screen.queryByText(nextPageError)).not.toBeOnTheScreen();

  restoreWorkoutSets();
  recoverRequests();
  await press('Reintentar');
  await waitFor(() => expect(screen.queryByText(RECOVERY_ERROR)).not.toBeOnTheScreen());
  expect(await routineNamesInWholeList()).toEqual(routineNamesFromNewest(45));
});

it('shows an error and a retry when the history cannot be loaded', async () => {
  const loadError = 'No se pudo cargar tu historial.';
  const nextPageError = 'No se pudieron cargar más entrenamientos.';
  await openAppWithManyWorkouts();

  hideWorkoutSets();
  await openHistory();
  expect(await screen.findByText(loadError)).toBeOnTheScreen();
  restoreWorkoutSets();
  await press('Reintentar');
  expect(await screen.findByText('Rutina 45')).toBeOnTheScreen();
  expect(screen.queryByText(loadError)).not.toBeOnTheScreen();

  hideWorkoutSets();
  await scrollTo(1_300);
  expect(await screen.findByText(nextPageError)).toBeOnTheScreen();
  expect(screen.getByText('Rutina 26')).toBeOnTheScreen();
  restoreWorkoutSets();
  await press('Reintentar');
  expect(await routineNamesInWholeList()).toEqual(routineNamesFromNewest(45));
  expect(screen.queryByText(nextPageError)).not.toBeOnTheScreen();
});

it('adds a workout downloaded while the history is open', async () => {
  await openAppOnce();
  saveWorkouts([{ routineName: 'Rutina local', finishedAt: '2026-12-27T12:00:00.000Z' }]);
  await reopenApp();
  await openHistory();
  expect(await workoutLabels()).toHaveLength(1);

  const listScroll = watchListScroll();
  backUpWorkoutElsewhere({
    routineName: 'Rutina descargada',
    finishedAt: '2026-12-28T12:00:00.000Z',
  });
  await act(async () => leaveAndReturnToApp());

  expect(await screen.findByText('Rutina descargada')).toBeOnTheScreen();
  expect(await workoutLabels()).toEqual([
    'Rutina descargada, lunes 28 de diciembre, 30 min, 1 serie',
    'Rutina local, domingo 27 de diciembre, 30 min, 1 serie',
  ]);
  expect(listScroll).toHaveBeenLastCalledWith(expect.objectContaining({ y: 0 }));
});

it('shows the sets done and not done of a past workout', async () => {
  const threeSets: ExerciseValues = {
    name: 'Press inclinado',
    sets: [
      { reps: '12', weight: '20' },
      { reps: '10', weight: '25' },
      { reps: '8', weight: '30' },
    ],
  };
  const dips: ExerciseValues = { name: 'Fondos', sets: [{ reps: '8' }, { reps: '8' }] };
  await openAppWithRoutine('Rutina A', [threeSets, flyes, dips, benchPress]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await startWorkout('Rutina A');
  await openExercise('Press inclinado');
  await completeSet(1, { reps: '11', weight: '22,5' });
  await completeSet(2);
  await returnToExercises();
  await completeExercise(flyes);
  await openExercise('Press de banca');
  await completeSet(1, { reps: '1', weight: '' });
  await returnToExercises();
  jest.setSystemTime(new Date(2026, 11, 28, 10, 48, 20));
  await finishWithPendingExercises();
  await press('Listo');

  await openHistory();
  await openPastWorkout(/^Rutina A, lunes 28 de diciembre/);

  expect(screen.getByText('Lunes 28 de diciembre, 48 min 20 s')).toBeOnTheScreen();
  expect(exerciseResults()).toEqual([
    ['Press inclinado', '11 × 22,5 kg, 10 × 25 kg, 1 serie sin hacer'],
    ['Aperturas', '15 reps'],
    ['Fondos', 'Sin hacer'],
    ['Press de banca', '1 rep, 1 serie sin hacer'],
  ]);
  await press('Volver');
  expect(await workoutLabels()).toHaveLength(1);
});

it('keeps a past workout unchanged when its routine changes', async () => {
  await openAppWithRoutine('Rutina A', [benchPress, flyes]);
  jest.setSystemTime(new Date(2026, 11, 28, 10, 0, 0));
  await startWorkout('Rutina A');
  await completeExercise(benchPress);
  await completeExercise(flyes);
  await press('Finalizar entrenamiento');
  await press('Listo');

  await press('Editar Rutina A');
  await openExerciseEditor('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '5');
  await press('Quitar serie 2');
  await press('Listo');
  await openExerciseEditor('Aperturas');
  await press('Quitar ejercicio');
  await screen.findByRole('header', { name: 'Editar rutina' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Rutina B');
  await press('Guardar rutina');
  expect(await screen.findByText('Rutina B')).toBeOnTheScreen();
  expect(screen.getByText('1 ejercicio, 1 serie')).toBeOnTheScreen();

  await openHistory();
  expect(await workoutLabels()).toEqual([
    expect.stringMatching(/^Rutina A, lunes 28 de diciembre, .*, 3 series$/),
  ]);
  await openPastWorkout(/^Rutina A, /);
  expect(exerciseResults()).toEqual([
    ['Press de banca', '12 × 20 kg, 10 × 25 kg'],
    ['Aperturas', '15 reps'],
  ]);
});

it('shows an error and a retry when a past workout cannot be loaded', async () => {
  const loadError = 'No se pudo cargar el entrenamiento.';
  await openAppOnce();
  saveWorkouts([{ routineName: 'Rutina A', finishedAt: '2026-12-28T12:00:00.000Z' }]);
  await reopenApp();
  await openHistory();
  await workoutLabels();

  hideWorkoutSets();
  await press('Rutina A, lunes 28 de diciembre, 30 min, 1 serie');
  expect(await screen.findByText(loadError)).toBeOnTheScreen();

  restoreWorkoutSets();
  await press('Reintentar');
  expect(await screen.findByText('Lunes 28 de diciembre, 30 min 0 s')).toBeOnTheScreen();
  expect(exerciseResults()).toEqual([['Fondos', '8 reps']]);
  expect(screen.queryByText(loadError)).not.toBeOnTheScreen();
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
  await press('Crear ejercicio nuevo');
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

async function openExerciseEditor(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('button', { name: 'Quitar ejercicio' });
}

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

/** Completes the current set, with other values than the planned ones if they are given. */
async function completeSet(position: number, { reps, weight }: Partial<SetValues> = {}) {
  if (reps !== undefined) {
    await fireEvent.changeText(screen.getByLabelText('Repeticiones, toca para escribir'), reps);
  }
  if (weight !== undefined) {
    await fireEvent.changeText(screen.getByLabelText('Peso en kg, toca para escribir'), weight);
  }
  await press(`Completar serie ${position}`);
  // Right after saving, the main button ignores presses.
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

async function returnToExercises() {
  await press('Volver');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

async function finishWithPendingExercises() {
  await press('Finalizar entrenamiento');
  // The panel repeats the label of the button that opened it, and is the last one on the screen.
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finalizar entrenamiento' }).at(-1)!);
  await screen.findByRole('header', { name: / terminada$/ });
}

/** Creates the database of the phone, so rows can be added to it. */
async function openAppOnce() {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
}

/** Lets the sync that starts when opening end. */
async function reopenApp() {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  jest.setSystemTime(new Date(2026, 11, 29, 12, 0, 0));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

type SavedWorkout = { routineName: string; finishedAt: string };

/** Adds to the phone workouts of 30 minutes, with their only set done. */
function saveWorkouts(workouts: SavedWorkout[]) {
  const date = '2025-01-01T00:00:00.000Z';
  runOnDatabase(`
    INSERT OR IGNORE INTO routines (id, name, created_at, updated_at)
      VALUES ('routine', 'Rutina', '${date}', '${date}');
    INSERT OR IGNORE INTO exercises (id, name, created_at, updated_at)
      VALUES ('exercise', 'Fondos', '${date}', '${date}');
  `);
  for (const { routineName, finishedAt } of workouts) {
    const id = routineName;
    runOnDatabase(`
      INSERT INTO workouts
        (id, routine_id, routine_name, started_at, finished_at, created_at, updated_at)
        VALUES ('${id}', 'routine', '${routineName}', '${startOf(finishedAt)}', '${finishedAt}',
          '${date}', '${date}');
      INSERT INTO workout_exercises
        (id, workout_id, exercise_id, name, position, created_at, updated_at)
        VALUES ('${id}', '${id}', 'exercise', 'Fondos', 1, '${date}', '${date}');
      INSERT INTO workout_sets
        (id, workout_exercise_id, position, planned_reps, weight_unit, reps, completed_at,
          created_at, updated_at)
        VALUES ('${id}', '${id}', 1, 8, 'kg', 8, '${finishedAt}', '${date}', '${date}');
    `);
  }
}

/** The same, on the server. */
function backUpWorkoutElsewhere({ routineName, finishedAt }: SavedWorkout) {
  const dates = { created_at: '2025-01-01T00:00:00.000Z', updated_at: '2025-01-01T00:00:00.000Z' };
  if (serverRoutines.length === 0) {
    serverRoutines.push({
      ...dates,
      id: 'server-routine',
      name: 'Rutina',
      is_available: true,
      deleted_at: null,
    });
    serverExercises.push({ ...dates, id: 'server-exercise', name: 'Fondos', type: 'reps' });
  }
  serverWorkouts.push({
    ...dates,
    id: routineName,
    routine_id: serverRoutines[0].id,
    routine_name: routineName,
    started_at: startOf(finishedAt),
    finished_at: finishedAt,
    deleted_at: null,
  });
  serverWorkoutExercises.push({
    ...dates,
    id: routineName,
    workout_id: routineName,
    exercise_id: serverExercises[0].id,
    name: 'Fondos',
    type: 'reps',
    position: 1,
  });
  serverWorkoutSets.push({
    ...dates,
    id: routineName,
    workout_exercise_id: routineName,
    position: 1,
    planned_reps: 8,
    planned_duration_seconds: null,
    is_to_failure: false,
    planned_weight: null,
    weight_unit: 'kg',
    reps: 8,
    duration_seconds: null,
    weight: null,
    completed_at: finishedAt,
    corrected_at: null,
  });
}

function startOf(finishedAt: string) {
  return new Date(Date.parse(finishedAt) - 30 * 60_000).toISOString();
}

/** One per day, except two at the same moment, which the first page separates. */
async function openAppWithManyWorkouts() {
  await openAppOnce();
  saveWorkouts(
    Array.from({ length: 45 }, (_, index) => {
      const position = index + 1;
      const day = position === 26 ? 25 : position;
      return {
        routineName: routineName(position),
        finishedAt: new Date(Date.UTC(2026, 0, day, 12)).toISOString(),
      };
    }),
  );
  await reopenApp();
}

function routineNamesFromNewest(count: number) {
  return Array.from({ length: count }, (_, index) => routineName(count - index));
}

function routineName(position: number) {
  return `Rutina ${String(position).padStart(2, '0')}`;
}

async function scrollTo(offset: number) {
  await fireEvent.scroll(screen.getByTestId('workout-list'), {
    nativeEvent: { contentOffset: { x: 0, y: offset } },
  });
  await act(async () => jest.advanceTimersByTimeAsync(100));
}

async function routineNamesInWholeList() {
  const nameByPosition = new Map<number, string>();
  for (let offset = 0; offset <= 5_000; offset += 500) {
    await scrollTo(offset);
    for (const name of screen.queryAllByText(/^Rutina \d/)) {
      nameByPosition.set(distanceFromTop(name), name.props.children);
    }
  }
  return [...nameByPosition].sort(([first], [second]) => first - second).map(([, name]) => name);
}

async function openHistory() {
  await press('Historial');
  await screen.findByRole('header', { name: 'Historial' });
}

async function openPastWorkout(name: RegExp) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await screen.findByRole('header', { name: 'Rutina A' });
}

/** The name of each exercise of the open workout with what was done, from top to bottom. */
function exerciseResults() {
  return screen.getAllByTestId('exercise-result').map((exercise) =>
    within(exercise)
      .getAllByText(/./)
      .map((text) => text.props.children),
  );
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

/** Leaves the phone with its data, but as if it had not completed its first download. */
function forgetFirstDownload() {
  runOnDatabase('DELETE FROM recoveries');
}

function hideWorkoutSets() {
  runOnDatabase('ALTER TABLE workout_sets RENAME TO unreachable_sets');
}

function restoreWorkoutSets() {
  runOnDatabase('ALTER TABLE unreachable_sets RENAME TO workout_sets');
}

// The list does not really move in Jest, so its scroll orders are what can be checked.
function watchListScroll() {
  const listScroll = jest.mocked(ScrollView.prototype.scrollTo);
  listScroll.mockClear();
  return listScroll;
}

async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}
