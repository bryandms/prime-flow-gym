import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { colors } from '@/shared/ui';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { dragRow, holdRow } from '../test-support/drag';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import {
  holdQueries,
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { returnToVersionWithoutOrder } from '../test-support/previous-versions';
import { startSignedIn } from '../test-support/secure-store';
import {
  lastUpload,
  listUploads,
  loseConnection,
  serverExercises,
  serverRoutineExercises,
  startSupabaseServer,
} from '../test-support/supabase-server';

const ORDER_ERROR = 'No se pudo cambiar el orden. Inténtalo de nuevo.';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('moves an exercise up and down, also after reopening the app', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos', 'Remo']);

  await dragRow('Mover Press de banca', 2);
  await wait(1);
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca', 'Remo']);
  await reopenRoutine();
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca', 'Remo']);

  await dragRow('Mover Remo', -3);
  await wait(1);
  expect(exerciseNames()).toEqual(['Remo', 'Aperturas', 'Fondos', 'Press de banca']);
  await reopenRoutine();
  expect(exerciseNames()).toEqual(['Remo', 'Aperturas', 'Fondos', 'Press de banca']);
});

it('moves an exercise with the actions of TalkBack', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);
  expect(listActions('Press de banca')).toEqual(['Bajar']);
  expect(listActions('Aperturas')).toEqual(['Subir', 'Bajar']);
  expect(listActions('Fondos')).toEqual(['Subir']);

  await chooseAction('Press de banca', 'Bajar');
  expect(exerciseNames()).toEqual(['Aperturas', 'Press de banca', 'Fondos']);
  await chooseAction('Fondos', 'Subir');
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca']);

  await reopenRoutine();
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca']);
});

it('saves nothing when an exercise is dropped in its own place', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);
  const savedRows = readFromDatabase('SELECT * FROM routine_exercises ORDER BY id');
  const uploadCount = listUploads().length;

  const { moveBy, drop } = await holdRow('Mover Aperturas');
  await moveBy(1);
  await moveBy(-1);
  await drop();
  await wait(1);

  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos']);
  expect(readFromDatabase('SELECT * FROM routine_exercises ORDER BY id')).toEqual(savedRows);
  expect(listUploads()).toHaveLength(uploadCount);
});

it('shows no handle for a single exercise', async () => {
  await openApp();
  await createRoutine(['Press de banca']);
  expect(exerciseNames()).toEqual(['Press de banca']);
  expect(screen.queryByLabelText(/^Mover /)).not.toBeOnTheScreen();

  await createExercise('Aperturas');
  expect(screen.getAllByLabelText(/^Mover /)).toHaveLength(2);
});

it('returns to the previous order with a message when saving fails', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);
  runOnDatabase(`
    CREATE TRIGGER reject_entries BEFORE INSERT ON outbox
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await dragRow('Mover Press de banca', 2);
  await wait(1);
  expect(screen.getByText(ORDER_ERROR)).toBeOnTheScreen();
  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos']);

  runOnDatabase('DROP TRIGGER reject_entries');
  await dragRow('Mover Press de banca', 1);
  await wait(1);
  expect(screen.queryByText(ORDER_ERROR)).not.toBeOnTheScreen();
  expect(exerciseNames()).toEqual(['Aperturas', 'Press de banca', 'Fondos']);
  await reopenRoutine();
  expect(exerciseNames()).toEqual(['Aperturas', 'Press de banca', 'Fondos']);
});

it('moves exercises that have the same position', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);
  // Two devices without connection can give the same position. Then the id decides.
  runOnDatabase('UPDATE routine_exercises SET position = 1');
  for (const routineExercise of serverRoutineExercises) routineExercise.position = 1;
  await reopenRoutine();
  const [first, second, third] = exerciseNames();

  await dragRow(`Mover ${first}`, 0);
  await wait(1);
  expect(readFromDatabase('SELECT DISTINCT position FROM routine_exercises')).toHaveLength(1);

  await dragRow(`Mover ${first}`, 1);
  await wait(1);
  expect(exerciseNames()).toEqual([second, first, third]);
  await dragRow(`Mover ${third}`, -2);
  await wait(1);
  expect(exerciseNames()).toEqual([third, second, first]);
  await reopenRoutine();
  expect(exerciseNames()).toEqual([third, second, first]);
});

it('restores a removed exercise between the same ones after moving another', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos', 'Remo', 'Curl']);

  await removeExercise('Fondos');
  await dragRow('Mover Press de banca', 3);
  await wait(1);
  expect(exerciseNames()).toEqual(['Aperturas', 'Remo', 'Curl', 'Press de banca']);
  await press('Deshacer');
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Remo', 'Curl', 'Press de banca']);

  // Now the removed row and its copy are in the same place.
  await removeExercise('Fondos');
  await dragRow('Mover Press de banca', -3);
  await wait(1);
  await press('Deshacer');
  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos', 'Remo', 'Curl']);
  await reopenRoutine();
  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos', 'Remo', 'Curl']);
});

it('keeps the unsaved name of the routine when moving an exercise', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas']);
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Rutina B');

  await dragRow('Mover Press de banca', 1);
  await wait(1);

  expect(screen.getByLabelText('Nombre').props.value).toBe('Rutina B');
  expect(exerciseNames()).toEqual(['Aperturas', 'Press de banca']);
  expect(readFromDatabase('SELECT name FROM routines')).toEqual([{ name: 'Rutina A' }]);
  await press('Guardar rutina');
  await press('Editar Rutina B');
  expect(exerciseNames()).toEqual(['Aperturas', 'Press de banca']);
});

it('starts a workout in the new order, without changing the one in progress or the history', async () => {
  const firstOrder = ['Press de banca', 'Aperturas', 'Fondos'];
  const newOrder = ['Aperturas', 'Fondos', 'Press de banca'];
  await openApp();
  await createRoutine(firstOrder);
  await press('Volver');
  await press('Iniciar Rutina A');
  expect(workoutExerciseNames()).toEqual(firstOrder);

  await press('Volver');
  await openEditor();
  await dragRow('Mover Press de banca', 2);
  await wait(1);
  await press('Volver');
  await press('Continuar entrenamiento');
  expect(workoutExerciseNames()).toEqual(firstOrder);

  await finishWorkout();
  await press('Iniciar Rutina A');
  expect(workoutExerciseNames()).toEqual(newOrder);
  await finishWorkout();
  await press('Historial');
  expect(await pastExerciseNames(0)).toEqual(newOrder);
  await press('Volver');
  expect(await pastExerciseNames(1)).toEqual(firstOrder);
});

it('uploads an order changed offline when the connection returns', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos', 'Remo']);
  expect(serverOrder()).toEqual(['Press de banca', 'Aperturas', 'Fondos', 'Remo']);
  const recoverConnection = await goOffline();

  await dragRow('Mover Fondos', -1);
  await wait(1);
  await reopenRoutine();
  expect(exerciseNames()).toEqual(['Press de banca', 'Fondos', 'Aperturas', 'Remo']);
  expect(serverOrder()).toEqual(['Press de banca', 'Aperturas', 'Fondos', 'Remo']);

  await recoverConnection();
  expect(serverOrder()).toEqual(['Press de banca', 'Fondos', 'Aperturas', 'Remo']);
  expect(lastUpload().routine_exercises).toHaveLength(2);
  expect(lastUpload().planned_sets).toEqual([]);
  expect(readFromDatabase('SELECT * FROM outbox')).toEqual([]);
});

it('uploads only the visible exercises when moving one past a removed one', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos', 'Remo']);
  const [pressRow, , fondosRow] = serverRoutineExercises;
  await removeExercise('Aperturas');
  const uploadCount = listUploads().length;

  await dragRow('Mover Press de banca', 1);
  await wait(1);

  expect(exerciseNames()).toEqual(['Fondos', 'Press de banca', 'Remo']);
  expect(listUploads()).toHaveLength(uploadCount + 1);
  const uploadedIds = lastUpload().routine_exercises.map(({ id }) => id);
  expect(uploadedIds.sort()).toEqual([pressRow.id, fondosRow.id].sort());
});

it('shows the order of another device', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);
  await returnToApp();

  moveElsewhere(['Fondos', 'Press de banca', 'Aperturas']);
  await returnToApp();

  expect(exerciseNames()).toEqual(['Fondos', 'Press de banca', 'Aperturas']);
  await press('Volver');
  await press('Iniciar Rutina A');
  expect(workoutExerciseNames()).toEqual(['Fondos', 'Press de banca', 'Aperturas']);
});

it('does not interrupt a drag when a download arrives', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos', 'Remo']);
  await returnToApp();

  const { moveBy, drop } = await holdRow('Mover Press de banca');
  await moveBy(1);
  moveElsewhere(['Remo', 'Press de banca', 'Aperturas', 'Fondos']);
  await returnToApp();
  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos', 'Remo']);
  expect(rowStyle('Press de banca')).toMatchObject({
    backgroundColor: colors.raisedSurface,
    transform: [{ translateY: 64 }],
  });
  expect(rowStyle('Aperturas').transform).toEqual([{ translateY: -64 }]);

  await moveBy(1);
  await drop();
  await wait(1);

  // Below the same one as on the screen, in the order that arrived.
  expect(exerciseNames()).toEqual(['Remo', 'Aperturas', 'Fondos', 'Press de banca']);
  expect(serverOrder()).toEqual(['Remo', 'Aperturas', 'Fondos', 'Press de banca']);
});

it('moves nothing when the phone interrupts the drag', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);

  const { moveBy, interrupt } = await holdRow('Mover Press de banca');
  await moveBy(2);
  await interrupt();
  await wait(1);

  expect(exerciseNames()).toEqual(['Press de banca', 'Aperturas', 'Fondos']);
  expect(rowStyle('Press de banca')).not.toHaveProperty('transform');
  moveElsewhere(['Fondos', 'Press de banca', 'Aperturas']);
  await returnToApp();
  expect(exerciseNames()).toEqual(['Fondos', 'Press de banca', 'Aperturas']);
});

it('does not let the scroll take the drag', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);

  const { moveBy, tryToScroll, drop } = await holdRow('Mover Press de banca');
  await moveBy(1);
  await tryToScroll();
  await moveBy(1);
  await drop();
  await wait(1);

  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca']);
});

it('does not move another exercise until the order is saved', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);
  const saveOrder = holdQueries('UPDATE routine_exercises');
  await dragRow('Mover Press de banca', 2);

  await expect(holdRow('Mover Aperturas')).rejects.toThrow('does not accept the touch');
  await chooseAction('Aperturas', 'Bajar');
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca']);

  saveOrder();
  await wait(1);
  expect(exerciseNames()).toEqual(['Aperturas', 'Fondos', 'Press de banca']);
  await dragRow('Mover Aperturas', 1);
  await wait(1);
  expect(exerciseNames()).toEqual(['Fondos', 'Aperturas', 'Press de banca']);
});

it('recovers an order that the previous version ignored', async () => {
  await openApp();
  await createRoutine(['Press de banca', 'Aperturas', 'Fondos']);
  const places = readFromDatabase('SELECT id, position FROM routine_exercises');
  moveElsewhere(['Fondos', 'Press de banca', 'Aperturas']);
  await returnToApp();
  await screen.unmount();
  // The previous version downloads that order without saving it, and its cursor goes past it.
  for (const { id, position } of places) {
    runOnDatabase(`UPDATE routine_exercises SET position = ${position} WHERE id = '${id}'`);
  }
  returnToVersionWithoutOrder();

  await openApp();
  await wait(1);
  await openEditor();

  expect(exerciseNames()).toEqual(['Fondos', 'Press de banca', 'Aperturas']);
});

async function openApp() {
  await renderRouter('./app', { initialUrl: '/' });
}

/** Returns how to recover the connection. */
async function goOffline() {
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());

  return async () => {
    recoverRequests();
    await act(async () => reconnectNetwork());
    await wait(1);
  };
}

/** Also waits until the download ends. */
async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await wait(1);
}

async function reopenRoutine() {
  await screen.unmount();
  await openApp();
  await openEditor();
}

/** From the list of routines. Leaves its editor open. Each exercise has one set of 12 reps. */
async function createRoutine(names: string[]) {
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await press('Guardar rutina');
  await openEditor();
  for (const name of names) await createExercise(name);
}

async function openEditor() {
  await press('Editar Rutina A');
  await screen.findByDisplayValue('Rutina A');
}

async function createExercise(name: string) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await press('Continuar');
  await screen.findByRole('header', { name });
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '12');
  await press('Listo');
  await screen.findByRole('header', { name: 'Editar rutina' });
}

async function removeExercise(name: string) {
  await press(`${name}, 1 serie`);
  await press('Quitar ejercicio');
  await screen.findByRole('header', { name: 'Editar rutina' });
}

/** What TalkBack offers on the handle of that exercise. */
function listActions(exerciseName: string) {
  return findActions(exerciseName).map(({ label }) => label);
}

async function chooseAction(exerciseName: string, label: string) {
  const action = findActions(exerciseName).find((candidate) => candidate.label === label)!;
  await fireEvent(screen.getByLabelText(`Mover ${exerciseName}`), 'accessibilityAction', {
    nativeEvent: { actionName: action.name },
  });
  await wait(1);
}

function findActions(exerciseName: string): { name: string; label: string }[] {
  return screen.getByLabelText(`Mover ${exerciseName}`).props.accessibilityActions ?? [];
}

/** From top to bottom. */
function exerciseNames() {
  return screen
    .getAllByRole('button', { name: /, \d+ series?$/ })
    .map(({ props }) => props.accessibilityLabel.replace(/, \d+ series?$/, ''));
}

/** From top to bottom, in the workout that is open. */
function workoutExerciseNames() {
  return screen
    .getAllByRole('button', { name: /, Pendiente$/ })
    .map(({ props }) => props.accessibilityLabel.split(',')[0]);
}

/** From the list of exercises of a workout without done sets. Leaves the list of routines open. */
async function finishWorkout() {
  await press('Finalizar entrenamiento');
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finalizar entrenamiento' }).at(-1)!);
  await wait(1);
  await press('Listo');
}

/** From the history, where the newest workout goes first. Leaves that workout open. */
async function pastExerciseNames(index: number) {
  await fireEvent.press(screen.getAllByRole('button', { name: /^Rutina A, / })[index]);
  await wait(1);
  return screen
    .getAllByRole('button', { name: /^Corregir / })
    .map(({ props }) => props.accessibilityLabel.replace('Corregir ', ''));
}

/** The style of the whole row, which moves and is raised with its handle. */
function rowStyle(exerciseName: string) {
  return StyleSheet.flatten(screen.getByLabelText(`Mover ${exerciseName}`).parent!.props.style);
}

/** The names of the exercises in the backup of the routine, in their order. */
function serverOrder() {
  return serverRoutineExercises
    .filter((routineExercise) => !routineExercise.deleted_at)
    .sort((first, second) => first.position - second.position)
    .map(({ exercise_id: id }) => serverExercises.find((exercise) => exercise.id === id)!.name);
}

/** Another device saves that order now, and it is already uploaded. */
function moveElsewhere(names: string[]) {
  for (const [index, name] of names.entries()) {
    const { id: exerciseId } = serverExercises.find((exercise) => exercise.name === name)!;
    const routineExercise = serverRoutineExercises.find((row) => row.exercise_id === exerciseId)!;
    const change = { position: index + 1, updated_at: new Date().toISOString() };
    Object.assign(routineExercise, change);
  }
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await wait(1);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}
