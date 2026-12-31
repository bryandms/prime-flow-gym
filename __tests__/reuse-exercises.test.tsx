import { randomUUID } from 'node:crypto';

import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import {
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import {
  account,
  lastUpload,
  listUploads,
  loseConnection,
  pauseServer,
  serverExercises,
  serverPlannedSets,
  serverRoutineExercises,
  serverRoutines,
  startSupabaseServer,
} from '../test-support/supabase-server';

const ALREADY_IN_ROUTINE = 'Este ejercicio ya está en la rutina.';
const NO_EXERCISES = 'Todavía no tienes ejercicios guardados.';
const NO_MATCHES = 'Ningún ejercicio coincide con la búsqueda.';
const RECOVERY_ERROR = 'No se pudieron recuperar tus ejercicios.';
const RECOVERY_PROGRESS = 'Recuperando tus ejercicios…';

const backedUpExercise = {
  id: '1',
  name: 'Press de banca',
  type: 'reps',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

type SetValues = { reps: string; weight?: string };
type TypeLabel = 'Repeticiones' | 'Tiempo' | 'Cardio';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('adds a saved exercise to another routine with its own sets and rest', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12', weight: '20' }]);
  await press('Volver');
  await createRoutine('Rutina B');

  await reuseExercise('Press de banca', [
    { reps: '8', weight: '40' },
    { reps: '6', weight: '45' },
  ]);

  expect(await screen.findByRole('button', { name: 'Press de banca, 2 series' })).toBeOnTheScreen();
  await reopenApp();
  await openEditor('Rutina B');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['8', '40'],
    ['6', '45'],
  ]);
  expect(shownRest()).toBe('1:30');
});

it('does not change the other routine', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12', weight: '20' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await reuseExercise('Press de banca', [
    { reps: '8', weight: '40' },
    { reps: '6', weight: '45' },
  ]);
  await press('Volver');

  await openEditor('Rutina A');
  await openExercise('Press de banca');

  expect(savedSets()).toEqual([['12', '20']]);
  expect(shownRest()).toBe('Sin descanso');
});

it('reuses an exercise offline and backs it up once when the connection returns', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12', weight: '20' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  const recoverConnection = await goOffline();

  await reuseExercise('Press de banca', [{ reps: '8', weight: '40' }]);

  expect(await screen.findByRole('button', { name: 'Press de banca, 1 serie' })).toBeOnTheScreen();
  expect(serverRoutineExercises).toHaveLength(1);

  await recoverConnection();
  await wait(1);
  const uploadCount = listUploads().length;
  await returnToApp();

  expect(listUploads()).toHaveLength(uploadCount);
  expect(lastUpload().exercises).toEqual([]);
  expect(serverExercises).toHaveLength(1);
  expect(serverRoutineExercises).toEqual([
    expect.objectContaining({ exercise_id: serverExercises[0].id, rest_seconds: null }),
    expect.objectContaining({ exercise_id: serverExercises[0].id, rest_seconds: 90 }),
  ]);
  expect(serverPlannedSets).toEqual([
    expect.objectContaining({ reps: 12, weight: 20 }),
    expect.objectContaining({ reps: 8, weight: 40 }),
  ]);
});

it('shows only the fields of the type of the chosen exercise', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12' }]);
  await createTimedExercise('Plancha', 'Tiempo');
  await createTimedExercise('Caminadora', 'Cardio');
  await press('Volver');
  await createRoutine('Rutina B');
  await openList();

  await chooseExercise('Press de banca');
  expect(fieldLabels()).toEqual(['Repeticiones, serie 1', 'Peso en kg, serie 1']);
  await press('Volver');
  await chooseExercise('Plancha');
  expect(fieldLabels()).toEqual(['Tiempo, serie 1', 'Peso en kg, serie 1']);
  await press('Volver');
  await chooseExercise('Caminadora');
  expect(fieldLabels()).toEqual(['Duración (min:s)']);
  expect(screen.queryByRole('button', { name: 'Agregar serie' })).not.toBeOnTheScreen();
});

it('starts without the sets written for another exercise', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12' }]);
  await createExercise('Aperturas', [{ reps: '15' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await openList();
  await chooseExercise('Press de banca');
  await writeSets([{ reps: '8', weight: '40' }, { reps: '6' }]);
  await press('Más descanso');
  await press('Volver');

  await chooseExercise('Aperturas');

  expect(savedSets()).toEqual([['', '']]);
  expect(shownRest()).toBe('Sin descanso');
});

it('saves nothing when saving a reused exercise fails halfway', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await openList();
  await chooseExercise('Press de banca');
  await writeSets([{ reps: '8', weight: '40' }, { reps: '6' }]);
  runOnDatabase(`
    CREATE TRIGGER reject_second_set BEFORE INSERT ON planned_sets WHEN NEW.position = 2
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await press('Listo');

  expect(
    screen.getByText('No se pudo guardar el ejercicio. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(savedSets()).toEqual([
    ['8', '40'],
    ['6', ''],
  ]);
  expect(readFromDatabase('SELECT id FROM routine_exercises')).toHaveLength(1);
  expect(readFromDatabase('SELECT id FROM planned_sets')).toHaveLength(1);
  expect(readFromDatabase('SELECT id FROM outbox')).toEqual([]);
  await reopenApp();
  await openEditor('Rutina B');
  expect(screen.queryByText('Press de banca')).not.toBeOnTheScreen();
});

it('lists the saved exercises in alphabetical order with their type', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Sentadilla', [{ reps: '12' }]);
  await createTimedExercise('caminadora', 'Cardio');
  await createExercise('Curl', [{ reps: '12' }]);
  await createTimedExercise('Ábdominales', 'Tiempo');
  await press('Volver');
  await createRoutine('Rutina B');

  await openList();

  expect(listedExercises()).toEqual([
    ['Ábdominales', 'Tiempo'],
    ['caminadora', 'Cardio'],
    ['Curl', 'Repeticiones'],
    ['Sentadilla', 'Repeticiones'],
  ]);
});

it('finds an exercise ignoring accents and case', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Elevación de talón', [{ reps: '12' }]);
  await createExercise('Press de banca', [{ reps: '12' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await openList();

  await search('ELEVACION');
  expect(listedExercises()).toEqual([['Elevación de talón', 'Repeticiones']]);
  await search(' bánca ');
  expect(listedExercises()).toEqual([['Press de banca', 'Repeticiones']]);
  await search('');
  expect(listedExercises()).toHaveLength(2);
});

it('says when no exercise matches the search', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12' }]);
  await openList();
  expect(screen.queryByText(NO_MATCHES)).not.toBeOnTheScreen();

  await search('remo');

  expect(screen.getByText(NO_MATCHES)).toBeOnTheScreen();
  expect(listedExercises()).toEqual([]);
  expect(screen.getByRole('button', { name: 'Crear ejercicio nuevo' })).toBeOnTheScreen();
  await search('');
  expect(screen.queryByText(NO_MATCHES)).not.toBeOnTheScreen();
  expect(listedExercises()).toHaveLength(1);
});

it('does not let me choose an exercise that is already in the routine', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await createExercise('Remo', [{ reps: '12' }]);

  await openList();

  expect(listedExercises()).toEqual([
    ['Press de banca', 'Repeticiones'],
    ['Remo', 'Repeticiones', 'Ya está en la rutina'],
  ]);
  const chosenExercise = screen.getByRole('button', { name: /^Remo, / });
  expect(chosenExercise).toBeDisabled();
  await fireEvent.press(chosenExercise);
  await wait(1);
  expect(screen.getByRole('header', { name: 'Agregar ejercicio' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Remo' })).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /^Press de banca, / })).toBeEnabled();
});

it('lets me choose again an exercise removed from the routine', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12', weight: '20' }]);
  await openExercise('Press de banca');
  await press('Quitar ejercicio');

  await reuseExercise('Press de banca', [{ reps: '8', weight: '40' }]);

  expect(await screen.findByRole('button', { name: 'Press de banca, 1 serie' })).toBeOnTheScreen();
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['8', '40']]);
});

it('says when there are no saved exercises', async () => {
  await openApp();
  await createRoutine('Rutina A');

  await openList();

  expect(screen.getByText(NO_EXERCISES)).toBeOnTheScreen();
  expect(screen.queryByText(NO_MATCHES)).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear ejercicio nuevo' })).toBeOnTheScreen();
});

it('shows an error and a retry when the exercises cannot be loaded', async () => {
  const message = 'No se pudieron cargar los ejercicios.';
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  runOnDatabase('ALTER TABLE exercises RENAME COLUMN type TO unreachable_type');

  await openList();

  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear ejercicio nuevo' })).toBeOnTheScreen();
  runOnDatabase('ALTER TABLE exercises RENAME COLUMN unreachable_type TO type');
  await press('Reintentar');
  expect(listedExercises()).toEqual([['Press de banca', 'Repeticiones']]);
  expect(screen.queryByText(message)).not.toBeOnTheScreen();
});

it('shows an exercise that arrives from another device', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await openList();
  expect(listedExercises()).toEqual([['Press de banca', 'Repeticiones']]);

  serverExercises.push({ ...serverExercises[0], id: randomUUID(), name: 'Plancha', type: 'time' });
  await returnToApp();

  expect(listedExercises()).toEqual([
    ['Plancha', 'Tiempo'],
    ['Press de banca', 'Repeticiones'],
  ]);
});

it('shows the last result from another routine', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12', weight: '20' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await reuseExercise('Press de banca', [{ reps: '8', weight: '40' }]);
  await press('Volver');
  await openWorkoutExercise('Rutina A', 'Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, toca para escribir'), '11');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, toca para escribir'), '22,5');
  await press('Completar serie 1');
  await finishWorkout();

  await openWorkoutExercise('Rutina B', 'Press de banca');

  expect(await screen.findByText('Última vez: 11 reps × 22,5 kg')).toBeOnTheScreen();
  expect(screen.getByLabelText('Repeticiones, toca para escribir')).toHaveDisplayValue('8');
  expect(screen.getByLabelText('Peso en kg, toca para escribir')).toHaveDisplayValue('40');
});

it('recovers both configurations on another device', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12', weight: '20' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await reuseExercise('Press de banca', [
    { reps: '8', weight: '40' },
    { reps: '6', weight: '45' },
  ]);

  await signInOnAnotherDevice();

  await openEditor('Rutina A');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([['12', '20']]);
  expect(shownRest()).toBe('Sin descanso');
  await press('Volver');
  await press('Volver');
  await openEditor('Rutina B');
  await openExercise('Press de banca');
  expect(savedSets()).toEqual([
    ['8', '40'],
    ['6', '45'],
  ]);
  expect(shownRest()).toBe('1:30');
});

it('says that the exercise was added elsewhere while writing its sets', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await openList();
  await chooseExercise('Press de banca');
  await writeSets([{ reps: '8', weight: '40' }]);

  const routineId = serverRoutines.find(({ name }) => name === 'Rutina B')!.id;
  const [place] = serverRoutineExercises;
  serverRoutineExercises.push({ ...place, id: randomUUID(), routine_id: routineId });
  await returnToApp();

  expect(screen.getByText(ALREADY_IN_ROUTINE)).toBeOnTheScreen();
  expect(screen.queryByLabelText('Repeticiones, serie 1')).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Listo' })).not.toBeOnTheScreen();
  await press('Volver');
  expect(listedExercises()).toEqual([['Press de banca', 'Repeticiones', 'Ya está en la rutina']]);
});

it('does not add an exercise that is already in the routine', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', [{ reps: '12' }]);
  await press('Volver');
  await createRoutine('Rutina B');
  await openList();
  await chooseExercise('Press de banca');
  await writeSets([{ reps: '8', weight: '40' }]);
  // Like a download that is saved right before pressing the button.
  runOnDatabase(`
    INSERT INTO routine_exercises (id, routine_id, exercise_id, position, created_at, updated_at)
    SELECT 'downloaded', routines.id, exercises.id, 1, routines.created_at, routines.created_at
    FROM routines, exercises
    WHERE routines.name = 'Rutina B';
  `);

  await press('Listo');

  expect(screen.getByText(ALREADY_IN_ROUTINE)).toBeOnTheScreen();
  expect(screen.queryByText(/^No se pudo guardar/)).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Listo' })).not.toBeOnTheScreen();
  expect(readFromDatabase('SELECT id FROM routine_exercises')).toHaveLength(2);
  expect(readFromDatabase('SELECT id FROM planned_sets')).toHaveLength(1);
  expect(readFromDatabase('SELECT id FROM outbox')).toEqual([]);
});

it('shows that the exercises are being recovered', async () => {
  const finishRecovery = pauseServer();
  await openApp();
  await createRoutine('Rutina A');
  await openList();

  expect(screen.getByText(RECOVERY_PROGRESS)).toBeOnTheScreen();
  expect(screen.queryByText(NO_EXERCISES)).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear ejercicio nuevo' })).toBeOnTheScreen();

  serverExercises.push({ ...backedUpExercise });
  await act(async () => finishRecovery());
  await wait(1);
  expect(listedExercises()).toEqual([['Press de banca', 'Repeticiones']]);
  expect(screen.queryByText(RECOVERY_PROGRESS)).not.toBeOnTheScreen();

  await screen.unmount();
  runOnDatabase('DELETE FROM recoveries');
  const finishSecondRecovery = pauseServer();
  await openApp();
  await openEditor('Rutina A');
  await openList();
  expect(listedExercises()).toEqual([['Press de banca', 'Repeticiones']]);
  expect(screen.getByText(RECOVERY_PROGRESS)).toBeOnTheScreen();
  await search('remo');
  expect(screen.getByText(NO_MATCHES)).toBeOnTheScreen();
  expect(screen.getByText(RECOVERY_PROGRESS)).toBeOnTheScreen();

  await act(async () => finishSecondRecovery());
  await wait(1);
  expect(screen.getByText(NO_MATCHES)).toBeOnTheScreen();
  expect(screen.queryByText(RECOVERY_PROGRESS)).not.toBeOnTheScreen();
});

it('shows an error and a retry when the exercises cannot be recovered', async () => {
  const recoverRequests = loseConnection();
  await openApp();
  await createRoutine('Rutina A');
  await openList();

  expect(screen.getByText(RECOVERY_ERROR)).toBeOnTheScreen();
  expect(screen.queryByText(NO_EXERCISES)).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear ejercicio nuevo' })).toBeOnTheScreen();

  recoverRequests();
  serverExercises.push({ ...backedUpExercise });
  await press('Reintentar');
  expect(listedExercises()).toEqual([['Press de banca', 'Repeticiones']]);
  expect(screen.queryByText(RECOVERY_ERROR)).not.toBeOnTheScreen();

  await screen.unmount();
  runOnDatabase('DELETE FROM recoveries');
  const recoverRequestsAgain = loseConnection();
  await openApp();
  await openEditor('Rutina A');
  await openList();
  expect(listedExercises()).toEqual([['Press de banca', 'Repeticiones']]);
  expect(screen.getByText(RECOVERY_ERROR)).toBeOnTheScreen();
  await search('remo');
  expect(screen.getByText(NO_MATCHES)).toBeOnTheScreen();
  expect(screen.getByText(RECOVERY_ERROR)).toBeOnTheScreen();

  recoverRequestsAgain();
  serverExercises.push({ ...backedUpExercise, id: '2', name: 'Remo' });
  await press('Reintentar');
  expect(listedExercises()).toEqual([['Remo', 'Repeticiones']]);
  expect(screen.queryByText(RECOVERY_ERROR)).not.toBeOnTheScreen();
});

async function openApp() {
  await renderRouter('./app', { initialUrl: '/' });
}

async function reopenApp() {
  await screen.unmount();
  await openApp();
}

/** From the list of routines, and leaves its editor open. */
async function createRoutine(name: string) {
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await press('Guardar rutina');
  await openEditor(name);
}

async function openEditor(name: string) {
  await press(`Editar ${name}`);
  await screen.findByDisplayValue(name);
}

/** From the editor of the routine, and returns to it. Without rest. */
async function createExercise(name: string, sets: SetValues[]) {
  await openNewExercise(name, 'Repeticiones');
  await writeSets(sets);
  await saveSets();
}

/** From the editor of the routine, and returns to it. With one set of 1:30. */
async function createTimedExercise(name: string, type: 'Tiempo' | 'Cardio') {
  await openNewExercise(name, type);
  await fireEvent.changeText(screen.getByLabelText(/^(Tiempo, serie 1|Duración)/), '130');
  await saveSets();
}

/** Leaves its sets open. */
async function openNewExercise(name: string, type: TypeLabel) {
  await openList();
  await press('Crear ejercicio nuevo');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('radio', { name: type }));
  await press('Continuar');
  await screen.findByRole('header', { name });
}

/** From the editor of the routine, and returns to it. With a rest of 1:30. */
async function reuseExercise(name: string, sets: SetValues[]) {
  await openList();
  await chooseExercise(name);
  await writeSets(sets);
  await press('Más descanso');
  await saveSets();
}

async function openList() {
  await press('Agregar ejercicio');
  await screen.findByRole('header', { name: 'Agregar ejercicio' });
}

async function search(text: string) {
  await fireEvent.changeText(screen.getByLabelText('Buscar ejercicio'), text);
}

/** The texts of each row of the list of saved exercises, from top to bottom. */
function listedExercises() {
  return fromTopToBottom(screen.queryAllByTestId('saved-exercise')).map((row) =>
    within(row)
      .getAllByText(/./)
      .map((text) => text.props.children),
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

/** From the list of saved exercises. Leaves its sets open. */
async function chooseExercise(name: string) {
  await press(new RegExp(`^${name}, `));
  await screen.findByRole('header', { name });
}

/** The screen opens with its first set. */
async function writeSets(sets: SetValues[]) {
  for (const [index, { reps, weight = '' }] of sets.entries()) {
    const position = index + 1;
    if (index > 0) await press('Agregar serie');
    await fireEvent.changeText(screen.getByLabelText(`Repeticiones, serie ${position}`), reps);
    await fireEvent.changeText(screen.getByLabelText(`Peso en kg, serie ${position}`), weight);
  }
}

async function saveSets() {
  await press('Listo');
  await screen.findByRole('header', { name: 'Editar rutina' });
}

/** From the editor of the routine, or from the list of exercises of a workout. */
async function openExercise(name: string) {
  await press(new RegExp(`^${name}, `));
  await screen.findByRole('header', { name });
}

/** The reps and weight in the fields of each set. */
function savedSets() {
  return screen
    .getAllByLabelText(/^Repeticiones, serie \d+$/)
    .map((reps, index) => [
      reps.props.value,
      screen.getByLabelText(`Peso en kg, serie ${index + 1}`).props.value,
    ]);
}

function fieldLabels() {
  return screen
    .getAllByLabelText(/, serie \d+$|^Duración/)
    .filter(({ props }) => props.onChangeText)
    .map(({ props }) => props.accessibilityLabel);
}

/** The rest time of the open exercise of the routine. */
function shownRest() {
  return screen.getByText(/^(\d+:\d{2}|Sin descanso)$/).props.children;
}

/** From the list of routines. */
async function openWorkoutExercise(routineName: string, exerciseName: string) {
  await press(`Iniciar ${routineName}`);
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  await openExercise(exerciseName);
}

/** From an exercise with every set done, and returns to the list of routines. */
async function finishWorkout() {
  await press('Volver');
  await press('Finalizar entrenamiento');
  await press('Listo');
}

async function signInOnAnotherDevice() {
  await screen.unmount();
  startWithEmptyDatabase();
  startSignedOut();
  await openApp();
  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await press('Entrar');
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

/** Lets the sync that starts when returning end. */
async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await wait(1);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string | RegExp) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await wait(1);
}
