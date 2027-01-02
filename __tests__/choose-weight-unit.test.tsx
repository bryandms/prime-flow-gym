import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { disconnectNetwork, startWithNetwork } from '../test-support/network';
import { runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startWithNotifications } from '../test-support/notifications';
import { returnToVersionWithoutUnitChoice } from '../test-support/previous-versions';
import { startSignedIn } from '../test-support/secure-store';
import { serverWorkoutSets, startSupabaseServer } from '../test-support/supabase-server';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
  startWithNotifications();
});

it('logs the pending sets in the chosen unit without converting', async () => {
  await openWorkout([
    { name: 'Press de banca', sets: [{ result: '12' }, { result: '10' }, { result: '8' }] },
  ]);
  await openExercise('Press de banca');
  expect(chosenUnit()).toBe('kg');

  await fireEvent.changeText(weightInput('kg'), '45');
  await chooseUnit('lb');
  expect(chosenUnit()).toBe('lb');
  expect(weightInput('lb')).toHaveDisplayValue('45');
  await press('Completar serie 1');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 45 lb, Hecha',
    'Serie 2, 10 reps, Ahora',
    'Serie 3, 8 reps, Pendiente',
  ]);

  expect(chosenUnit()).toBe('lb');
  await fireEvent.changeText(weightInput('lb'), '47,5');
  await press('Completar serie 2');
  await press('Completar serie 3');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 45 lb, Hecha',
    'Serie 2, 10 reps × 47,5 lb, Hecha',
    'Serie 3, 8 reps, Hecha',
  ]);
});

it('keeps the unit of the done sets and of the routine', async () => {
  await openWorkout([
    {
      name: 'Press de banca',
      sets: [
        { result: '12', weight: '20' },
        { result: '10', weight: '25' },
      ],
    },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await chooseUnit('lb');
  await fireEvent.changeText(weightInput('lb'), '55');
  await press('Completar serie 2');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 20 kg, Hecha',
    'Serie 2, 10 reps × 55 lb, Hecha',
  ]);

  // Correcting a set does not change its unit either.
  await chooseSet(1);
  await fireEvent.changeText(weightInput('kg'), '22,5');
  await press('Guardar corrección');
  expect(setLabels()[0]).toBe('Serie 1, 12 reps × 22,5 kg, Hecha');

  await press('Volver');
  await press('Finalizar entrenamiento');
  await press('Listo');
  await press('Editar Rutina A');
  await openExercise('Press de banca');
  expect(chosenUnit()).toBe('kg');
  expect(screen.getByLabelText('Peso en kg, serie 1')).toHaveDisplayValue('20');
  expect(screen.getByLabelText('Peso en kg, serie 2')).toHaveDisplayValue('25');
});

it('keeps the chosen unit after reopening the app, offline', async () => {
  await openWorkout([{ name: 'Press de banca', sets: [{ result: '12' }, { result: '10' }] }]);
  await act(async () => disconnectNetwork());
  await openExercise('Press de banca');
  await chooseUnit('lb');
  await fireEvent.changeText(weightInput('lb'), '45');
  await press('Completar serie 1');
  await press('Volver');
  await openExercise('Press de banca');
  expect(chosenUnit()).toBe('lb');
  expect(weightInput('lb')).toBeOnTheScreen();

  await reopenWorkout();
  await openExercise('Press de banca');
  expect(chosenUnit()).toBe('lb');
  await fireEvent.changeText(weightInput('lb'), '47,5');
  await press('Completar serie 2');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 45 lb, Hecha',
    'Serie 2, 10 reps × 47,5 lb, Hecha',
  ]);
});

it('does not choose the unit when it cannot be saved', async () => {
  const saveError = 'No se pudo guardar la serie. Inténtalo de nuevo.';
  await openWorkout([{ name: 'Press de banca', sets: [{ result: '12' }] }]);
  await openExercise('Press de banca');
  runOnDatabase(`
    CREATE TRIGGER reject_changes BEFORE UPDATE ON workout_exercises
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);
  await chooseUnit('lb');
  expect(screen.getByText(saveError)).toBeOnTheScreen();
  expect(chosenUnit()).toBe('kg');
  expect(weightInput('kg')).toBeOnTheScreen();

  runOnDatabase('DROP TRIGGER reject_changes');
  await chooseUnit('lb');
  expect(screen.queryByText(saveError)).not.toBeOnTheScreen();
  expect(weightInput('lb')).toBeOnTheScreen();
});

it('saves the chosen unit with the stopwatch', async () => {
  await openWorkout([
    {
      name: 'Plancha',
      type: 'Tiempo',
      sets: [{ result: '30' }, { result: '45' }, { result: '100' }],
    },
  ]);
  await openExercise('Plancha');
  await chooseUnit('lb');
  await fireEvent.changeText(weightInput('lb'), '25');
  await press('Iniciar serie 1');
  await wait(30);
  expect(setLabels()).toEqual([
    'Serie 1, 0:30 × 25 lb, Hecha',
    'Serie 2, 0:45, Ahora',
    'Serie 3, 1:00, Pendiente',
  ]);

  // It ends with the app closed.
  await fireEvent.changeText(weightInput('lb'), '27,5');
  await press('Iniciar serie 2');
  await screen.unmount();
  await wait(60);
  await openAppInWorkout();
  await openExercise('Plancha');
  expect(setLabels()[1]).toBe('Serie 2, 0:45 × 27,5 lb, Hecha');

  // Finishing the workout saves it too.
  await fireEvent.changeText(weightInput('lb'), '30');
  await press('Iniciar serie 3');
  await press('Finalizar');
  await confirmFinish();
  await press('Listo');
  await press('Historial');
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, / }));
  expect(
    await screen.findByText(/^0:30 × 25 lb, 0:45 × 27,5 lb, 0:0\d × 30 lb$/),
  ).toBeOnTheScreen();
});

it('adds an extra set in the unit of the last one', async () => {
  await openWorkout([{ name: 'Press de banca', sets: [{ result: '12' }] }]);
  await openExercise('Press de banca');
  await chooseUnit('lb');
  // After a pending set, which has no weight yet.
  await press('Agregar serie');
  expect(chosenUnit()).toBe('lb');
  await fireEvent.changeText(weightInput('lb'), '45');
  await press('Completar serie 2');
  await press('Completar serie 1');

  await press('Agregar serie');
  expect(weightInput('lb')).toHaveDisplayValue('45');
  const labels = [
    'Serie 1, 12 reps, Hecha',
    'Serie 2, 12 reps × 45 lb, Hecha',
    'Serie 3, 12 reps × 45 lb, Ahora',
  ];
  expect(setLabels()).toEqual(labels);

  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(labels);
  expect(weightInput('lb')).toHaveDisplayValue('45');
});

it('backs up each set with its unit', async () => {
  await openWorkout([
    {
      name: 'Press de banca',
      sets: [
        { result: '12', weight: '20' },
        { result: '10', weight: '25' },
        { result: '8', weight: '30' },
      ],
    },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await chooseUnit('lb');
  await fireEvent.changeText(weightInput('lb'), '55');
  await press('Completar serie 2');
  await press('Finalizar');
  await confirmFinish();

  await waitFor(() => expect(serverWorkoutSets).toHaveLength(3));
  expect(serverWorkoutSets).toEqual([
    expect.objectContaining({ position: 1, weight: 20, weight_unit: 'kg' }),
    expect.objectContaining({ position: 2, weight: 55, weight_unit: 'lb' }),
    // Not done, so it keeps the unit of its plan.
    expect.objectContaining({ position: 3, planned_weight: 30, weight: null, weight_unit: 'kg' }),
  ]);
});

it('does not offer the unit in cardio or done sets', async () => {
  await openWorkout([
    { name: 'Caminadora', type: 'Cardio', sets: [{ result: '2000' }] },
    { name: 'Press de banca', sets: [{ result: '12' }, { result: '10' }] },
  ]);
  await openExercise('Caminadora');
  expect(screen.getByRole('button', { name: 'Iniciar serie 1' })).toBeOnTheScreen();
  expect(unitSelector()).not.toBeOnTheScreen();
  await press('Volver');

  await openExercise('Press de banca');
  expect(unitSelector()).toBeOnTheScreen();
  await press('Completar serie 1');
  expect(unitSelector()).toBeOnTheScreen();
  await chooseSet(1);
  expect(screen.getByRole('button', { name: 'Guardar corrección' })).toBeOnTheScreen();
  expect(unitSelector()).not.toBeOnTheScreen();
  await chooseSet(2);
  expect(unitSelector()).toBeOnTheScreen();
});

it('never shows a planned weight in the chosen unit', async () => {
  const plannedLabels = [
    'Serie 1, 12 reps × 20 kg, Ahora',
    'Serie 2, 10 reps × 25 kg, Pendiente',
    'Serie 3, 8 reps × 65 lb, Pendiente',
  ];
  await openWorkout([
    {
      name: 'Press de banca',
      sets: [
        { result: '12', weight: '20' },
        { result: '10', weight: '25' },
        { result: '8', weight: '65' },
      ],
    },
  ]);
  // Only an older version, or another device, leaves different units in the same exercise.
  runOnDatabase(
    "UPDATE workout_sets SET weight_unit = 'lb', planned_weight_unit = 'lb' WHERE position = 3",
  );
  await openExercise('Press de banca');
  expect(chosenUnit()).toBeUndefined();
  expect(setLabels()).toEqual(plannedLabels);

  await chooseUnit('lb');
  expect(setLabels()).toEqual(plannedLabels);
  expect(weightInput('lb')).toHaveDisplayValue('');
  await chooseUnit('kg');
  expect(setLabels()).toEqual(plannedLabels);
  expect(weightInput('kg')).toHaveDisplayValue('20');

  // What the user wrote stays.
  await fireEvent.changeText(weightInput('kg'), '45');
  await chooseUnit('lb');
  expect(weightInput('lb')).toHaveDisplayValue('45');

  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual(plannedLabels);
  expect(weightInput('lb')).toHaveDisplayValue('');
  await press('Completar serie 1');
  expect(setLabels()[0]).toBe('Serie 1, 12 reps, Hecha');
  expect(weightInput('lb')).toHaveDisplayValue('');
  await chooseSet(3);
  expect(weightInput('lb')).toHaveDisplayValue('65');
});

it('restores the planned unit when a set is marked as not done', async () => {
  await openWorkout([
    {
      name: 'Press de banca',
      sets: [
        { result: '12', weight: '20' },
        { result: '10', weight: '25' },
      ],
    },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await chooseUnit('lb');
  await fireEvent.changeText(weightInput('lb'), '55');
  await press('Completar serie 2');

  await chooseSet(2);
  await press('Marcar como no hecha');
  expect(setLabels()[1]).toBe('Serie 2, 10 reps × 25 kg, Ahora');
  // What was in its fields stays, like its unit.
  expect(chosenUnit()).toBe('lb');
  expect(weightInput('lb')).toHaveDisplayValue('55');

  // Done before choosing the unit, so its weight is not in lb.
  await chooseSet(1);
  await press('Marcar como no hecha');
  expect(setLabels()[0]).toBe('Serie 1, 12 reps × 20 kg, Ahora');
  expect(weightInput('lb')).toHaveDisplayValue('');
  await chooseUnit('kg');
  expect(weightInput('kg')).toHaveDisplayValue('20');

  await reopenWorkout();
  await openExercise('Press de banca');
  expect(setLabels()).toEqual([
    'Serie 1, 12 reps × 20 kg, Ahora',
    'Serie 2, 10 reps × 25 kg, Pendiente',
  ]);

  // Without a result, the server gets the unit of the plan.
  await press('Volver');
  await finishWorkout();
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(2));
  expect(serverWorkoutSets[1]).toMatchObject({
    planned_weight: 25,
    weight: null,
    weight_unit: 'kg',
  });
});

it('opens with the unit of the last weight when the routine has none', async () => {
  await openWorkout([
    { name: 'Press de banca', sets: [{ result: '12' }, { result: '10' }] },
    { name: 'Remo', sets: [{ result: '12', weight: '20' }] },
    { name: 'Fondos', unit: 'lb', sets: [{ result: '12' }] },
  ]);
  // Without a last time, the unit of the routine.
  await openExercise('Fondos');
  expect(chosenUnit()).toBe('lb');
  await press('Volver');
  await logWeight('Press de banca', { unit: 'kg', weight: '20' });
  await logWeight('Press de banca', { unit: 'lb', weight: '45' });
  await logWeight('Remo', { unit: 'lb', weight: '45' });
  await finishWorkout();

  await startWorkout();
  await openExercise('Press de banca');
  expect(chosenUnit()).toBe('lb');
  expect(weightInput('lb')).toHaveDisplayValue('');
  // A set without weight says nothing about the unit.
  await chooseUnit('kg');
  await press('Completar serie 1');
  await press('Volver');
  // The routine has a weight, so its unit stays.
  await openExercise('Remo');
  expect(chosenUnit()).toBe('kg');
  expect(weightInput('kg')).toHaveDisplayValue('20');
  await press('Volver');
  await finishWorkout();

  await startWorkout();
  await openExercise('Press de banca');
  expect(chosenUnit()).toBe('lb');
  await press('Volver');
  await logWeight('Press de banca', { unit: 'kg', weight: '20' });
  await finishWorkout();
  await deleteLastWorkout();

  await startWorkout();
  await openExercise('Press de banca');
  expect(chosenUnit()).toBe('lb');
  await press('Completar serie 1');
  expect(setLabels()).toEqual(['Serie 1, 12 reps, Hecha', 'Serie 2, 10 reps, Ahora']);
});

it('keeps a workout in progress when updating from the previous version', async () => {
  const labels = ['Serie 1, 12 reps × 20 kg, Hecha', 'Serie 2, 10 reps × 25 kg, Ahora'];
  await openWorkout([
    {
      name: 'Press de banca',
      sets: [
        { result: '12', weight: '20' },
        { result: '10', weight: '25' },
      ],
    },
  ]);
  await openExercise('Press de banca');
  await press('Completar serie 1');
  await screen.unmount();
  returnToVersionWithoutUnitChoice();

  await openAppInWorkout();
  await openExercise('Press de banca');
  expect(chosenUnit()).toBe('kg');
  expect(setLabels()).toEqual(labels);
  await chooseUnit('lb');
  await fireEvent.changeText(weightInput('lb'), '55');
  await press('Completar serie 2');
  expect(setLabels()[1]).toBe('Serie 2, 10 reps × 55 lb, Hecha');
  await chooseSet(2);
  await press('Marcar como no hecha');
  expect(setLabels()).toEqual(labels);
});

it('corrects a set left undone without a planned weight in the chosen unit', async () => {
  await openWorkout([{ name: 'Press de banca', sets: [{ result: '12' }, { result: '10' }] }]);
  await logWeight('Press de banca', { unit: 'lb', weight: '45' });
  await finishWorkout();
  await waitFor(() => expect(serverWorkoutSets).toHaveLength(2));
  expect(serverWorkoutSets[1]).toMatchObject({ weight: null, weight_unit: 'lb' });

  await press('Historial');
  await fireEvent.press(await screen.findByRole('button', { name: /^Rutina A, / }));
  await press('Corregir Press de banca');
  await fireEvent.changeText(await screen.findByLabelText('Repeticiones, serie 2'), '10');
  await fireEvent.changeText(screen.getByLabelText('Peso en lb, serie 2'), '47,5');
  await press('Listo');
  expect(await screen.findByText('12 × 45 lb, 10 × 47,5 lb')).toBeOnTheScreen();
  await waitFor(() =>
    expect(serverWorkoutSets[1]).toMatchObject({ weight: 47.5, weight_unit: 'lb' }),
  );

  await press('Volver');
  await press('Entrenar');
  await startWorkout();
  await openExercise('Press de banca');
  expect(chosenUnit()).toBe('lb');
});

it('keeps a written weight that is the same number as the planned one', async () => {
  await openWorkout([
    {
      name: 'Press de banca',
      sets: [
        { result: '12', weight: '20' },
        { result: '10', weight: '25' },
      ],
    },
  ]);
  await openExercise('Press de banca');
  await chooseUnit('lb');
  await fireEvent.changeText(weightInput('lb'), '20');
  await chooseUnit('kg');
  expect(weightInput('kg')).toHaveDisplayValue('20');
  await chooseUnit('lb');
  expect(weightInput('lb')).toHaveDisplayValue('20');

  // Once deleted, the planned one returns, and it was not written.
  await fireEvent.changeText(weightInput('lb'), '');
  await chooseUnit('kg');
  expect(weightInput('kg')).toHaveDisplayValue('20');
  await chooseUnit('lb');
  expect(weightInput('lb')).toHaveDisplayValue('');

  // Also with the buttons.
  await chooseUnit('kg');
  await chooseSet(2);
  await press('Más kg');
  await press('Menos kg');
  await chooseUnit('lb');
  expect(weightInput('lb')).toHaveDisplayValue('25');

  // After marking a set as not done, its weight is the planned one only in the same unit.
  await press('Completar serie 2');
  await chooseSet(2);
  await press('Marcar como no hecha');
  await chooseUnit('kg');
  await chooseUnit('lb');
  expect(weightInput('lb')).toHaveDisplayValue('25');
  await chooseUnit('kg');
  await chooseSet(1);
  await press('Completar serie 1');
  await chooseSet(1);
  await press('Marcar como no hecha');
  await chooseUnit('lb');
  expect(weightInput('lb')).toHaveDisplayValue('');

  // An extra set is planned with the weight of the last one.
  await chooseSet(2);
  await press('Completar serie 2');
  await press('Agregar serie');
  expect(weightInput('lb')).toHaveDisplayValue('25');
  await chooseUnit('kg');
  expect(weightInput('kg')).toHaveDisplayValue('');
  await chooseUnit('lb');
  expect(weightInput('lb')).toHaveDisplayValue('25');
});

it('gives the chosen unit only to the undone sets of its exercise when finishing', async () => {
  await openWorkout([
    { name: 'Press de banca', sets: [{ result: '12' }, { result: '10' }] },
    { name: 'Remo', sets: [{ result: '12' }, { result: '10' }] },
  ]);
  await openExercise('Press de banca');
  await fireEvent.changeText(weightInput('kg'), '20');
  await press('Completar serie 1');
  await chooseUnit('lb');
  await press('Volver');
  await finishWorkout();

  await waitFor(() => expect(serverWorkoutSets).toHaveLength(4));
  expect(serverWorkoutSets.map(({ weight, weight_unit }) => [weight, weight_unit])).toEqual([
    [20, 'kg'],
    [null, 'lb'],
    [null, 'kg'],
    [null, 'kg'],
  ]);
});

it('keeps the logged weight of a set marked as not done after returning to the exercise', async () => {
  await openWorkout([{ name: 'Press de banca', sets: [{ result: '12', weight: '20' }] }]);
  await openExercise('Press de banca');
  await chooseUnit('lb');
  await fireEvent.changeText(weightInput('lb'), '20');
  await press('Completar serie 1');
  await press('Volver');

  await openExercise('Press de banca');
  await chooseSet(1);
  await press('Marcar como no hecha');
  await chooseUnit('kg');
  await chooseUnit('lb');
  expect(weightInput('lb')).toHaveDisplayValue('20');
});

type WeightUnit = 'kg' | 'lb';
/** The result is the number of reps, or the digits of the time. */
type SetValues = { result: string; weight?: string };
type ExerciseValues = {
  name: string;
  type?: 'Repeticiones' | 'Tiempo' | 'Cardio';
  unit?: WeightUnit;
  sets: SetValues[];
};

/** Creates the routine, starts it and leaves the list of exercises open. */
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

async function startWorkout() {
  await press('Iniciar Rutina A');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** Leaves the list of exercises open. */
async function reopenWorkout() {
  await screen.unmount();
  await openAppInWorkout();
}

async function openAppInWorkout() {
  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');
}

/** Completes the next set of the exercise, from the list of exercises. */
async function logWeight(name: string, { unit, weight }: { unit: WeightUnit; weight: string }) {
  await openExercise(name);
  await chooseUnit(unit);
  await fireEvent.changeText(weightInput(unit), weight);
  await fireEvent.press(screen.getByRole('button', { name: /^Completar serie/ }));
  await wait(1);
  await press('Volver');
}

/** From the list of exercises, with some pending. Leaves the list of routines open. */
async function finishWorkout() {
  await press('Finalizar entrenamiento');
  await confirmFinish();
  await press('Listo');
}

/** From the list of routines, and returns to it. */
async function deleteLastWorkout() {
  await press('Historial');
  const [lastWorkout] = await screen.findAllByRole('button', { name: /^Rutina A, / });
  await fireEvent.press(lastWorkout);
  await press('Eliminar entrenamiento');
  await fireEvent.press(screen.getAllByRole('button', { name: 'Eliminar entrenamiento' }).at(-1)!);
  await wait(1);
  await press('Entrenar');
}

/** The panel repeats the label of the button that opened it, and is the last one on the screen. */
async function confirmFinish() {
  await fireEvent.press(screen.getAllByRole('button', { name: 'Finalizar entrenamiento' }).at(-1)!);
  await wait(1);
}

async function addExercise({ name, type = 'Repeticiones', unit = 'kg', sets }: ExerciseValues) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('radio', { name: type }));
  await press('Continuar');
  await screen.findByRole('header', { name });
  if (type !== 'Cardio') await chooseUnit(unit);
  for (const [index, { result, weight = '' }] of sets.entries()) {
    const position = index + 1;
    if (index > 0) await press('Agregar serie');
    await fireEvent.changeText(screen.getByLabelText(resultLabels[type](position)), result);
    if (type === 'Cardio') continue;
    await fireEvent.changeText(screen.getByLabelText(`Peso en ${unit}, serie ${position}`), weight);
  }
  await press('Listo');
}

const resultLabels = {
  Repeticiones: (position: number) => `Repeticiones, serie ${position}`,
  Tiempo: (position: number) => `Tiempo, serie ${position}`,
  Cardio: () => 'Duración (min:s)',
};

async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

/** The position, values and status of each set of the open exercise, from top to bottom. */
function setLabels() {
  return screen.getAllByLabelText(/^Serie \d+, /).map((set) => set.props.accessibilityLabel);
}

async function chooseSet(position: number) {
  await press(setLabels()[position - 1]);
}

async function chooseUnit(unit: WeightUnit) {
  await fireEvent.press(screen.getByRole('radio', { name: unit }));
  await wait(1);
}

function unitSelector() {
  return screen.queryByLabelText('Unidad de peso');
}

/** Undefined when none is selected. */
function chosenUnit() {
  return screen.queryByRole('radio', { checked: true })?.props.accessibilityLabel;
}

function weightInput(unit: WeightUnit) {
  return screen.getByLabelText(`Peso en ${unit}, toca para escribir`);
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await wait(1);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}
