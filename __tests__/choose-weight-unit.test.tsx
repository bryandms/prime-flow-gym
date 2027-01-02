import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { disconnectNetwork, startWithNetwork } from '../test-support/network';
import { runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startWithNotifications } from '../test-support/notifications';
import { startSignedIn } from '../test-support/secure-store';
import { startSupabaseServer } from '../test-support/supabase-server';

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
  await renderRouter('./app', { initialUrl: '/' });
  await press('Continuar entrenamiento');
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
