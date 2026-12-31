import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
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

it('counts down from the target and saves the set at the end', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }] },
    { name: 'Caminadora', type: 'Cardio', sets: [{ time: '2000' }] },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');

  // Each press takes one second.
  expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
  expect(screen.getByText('0:59')).toBeOnTheScreen();
  expect(screen.getByText('de 1:00')).toBeOnTheScreen();
  await wait(21);
  expect(screen.getByText('0:38')).toBeOnTheScreen();
  await wait(37);
  expect(screen.getByText('0:01')).toBeOnTheScreen();
  await wait(1);
  expect(screen.queryByText('de 1:00')).not.toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, 1:00 × 10 kg, Hecha', 'Serie 2, 0:45, Ahora']);

  await press('Iniciar serie 2');
  expect(screen.getByText('Serie 2 de 2')).toBeOnTheScreen();
  expect(screen.getByText('Serie 1: 1:00 × 10 kg completada')).toBeOnTheScreen();
  await wait(44);
  await press('Volver');

  await openExercise('Caminadora');
  await press('Iniciar serie 1');
  expect(screen.getByText('19:59')).toBeOnTheScreen();
  await wait(1_199);
  expect(setLabels()).toEqual(['Serie 1, 20:00, Hecha']);
});

it('saves the weight and the target written before starting', async () => {
  await openWorkout([{ name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }] }]);
  await openExercise('Plancha');
  await fireEvent.changeText(timeInput(), '');
  await press('Iniciar serie 1');
  expect(screen.getByText('Escribe un tiempo entre 0:01 y 9:59:59.')).toBeOnTheScreen();
  await fireEvent.changeText(timeInput(), '130');
  await fireEvent.changeText(weightInput(), '12,5');
  await press('Iniciar serie 1');
  expect(screen.getByText('de 1:30')).toBeOnTheScreen();
  await wait(89);
  expect(setLabels()).toEqual(['Serie 1, 1:30 × 12,5 kg, Hecha', 'Serie 2, 0:45, Ahora']);

  // What was planned does not change.
  await chooseSet(1);
  await press('Marcar como no hecha');
  expect(setLabels()[0]).toBe('Serie 1, 1:00 × 10 kg, Ahora');
});

it('starts the rest when the stopwatch ends', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }], rest: '1:30' },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }], rest: '0:15' },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(58);
  expect(screen.queryByText('Descanso')).not.toBeOnTheScreen();
  await wait(1);
  expect(screen.getByText('Descanso')).toBeOnTheScreen();
  expect(screen.getByText('1:30')).toBeOnTheScreen();
  expect(setLabels()).toEqual(['Serie 1, 1:00, Hecha', 'Serie 2, 0:45, Pendiente']);
  await press('Saltar descanso');
  await press('Volver');
  await openExercise('Fondos');
  await press('Completar serie 1');
  await press('Saltar descanso');
  await press('Volver');

  // Not after the last pending set of the workout.
  await openExercise('Plancha');
  await press('Iniciar serie 2');
  await wait(60);
  expect(setLabels()).toEqual(['Serie 1, 1:00, Hecha', 'Serie 2, 0:45, Hecha']);
  expect(screen.queryByText(/^Descanso/)).not.toBeOnTheScreen();
});

it('corrects the time saved by the stopwatch', async () => {
  await openWorkout([{ name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }] }]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  await wait(59);

  await chooseSet(1);
  expect(timeInput()).toHaveDisplayValue('1:00');
  expect(weightInput()).toHaveDisplayValue('10');
  expect(screen.queryByRole('button', { name: /^Iniciar serie/ })).not.toBeOnTheScreen();
  await fireEvent.changeText(timeInput(), '52');
  await press('Guardar corrección');
  expect(setLabels()).toEqual(['Serie 1, 0:52 × 10 kg, Hecha', 'Serie 2, 0:45, Ahora']);

  await chooseSet(1);
  await press('Marcar como no hecha');
  expect(setLabels()[0]).toBe('Serie 1, 1:00 × 10 kg, Ahora');
  await press('Iniciar serie 1');
  expect(screen.getByText('0:51')).toBeOnTheScreen();
});

it('logs a set without the stopwatch', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100', weight: '10' }, { time: '45' }], rest: '1:30' },
    { name: 'Caminadora', type: 'Cardio', sets: [{ time: '2000' }] },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  await openExercise('Plancha');
  expect(screen.queryByRole('button', { name: /^Completar serie/ })).not.toBeOnTheScreen();
  await fireEvent.changeText(timeInput(), '52');
  await press('Registrar sin cronómetro');
  expect(setLabels()).toEqual(['Serie 1, 0:52 × 10 kg, Hecha', 'Serie 2, 0:45, Pendiente']);
  expect(screen.getByText('1:29')).toBeOnTheScreen();
  await press('Volver');

  await openExercise('Caminadora');
  expect(screen.getByRole('button', { name: 'Iniciar serie 1' })).toBeOnTheScreen();
  await press('Registrar sin cronómetro');
  expect(setLabels()).toEqual(['Serie 1, 20:00, Hecha']);
  await press('Volver');

  await openExercise('Fondos');
  expect(screen.queryByRole('button', { name: /^Iniciar serie/ })).not.toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Registrar sin cronómetro' })).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Completar serie 1' })).toBeOnTheScreen();
});

it('shows the stopwatch in the list and in other exercises', async () => {
  await openWorkout([
    { name: 'Plancha', sets: [{ time: '100' }, { time: '45' }] },
    { name: 'Fondos', type: 'Repeticiones', sets: [{ time: '12' }] },
  ]);
  await openExercise('Plancha');
  await press('Iniciar serie 1');
  expect(screen.queryByText('Cronómetro')).not.toBeOnTheScreen();

  await press('Volver');
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();
  expect(screen.getAllByText('Plancha')).toHaveLength(2);
  expect(screen.getByText('0:58')).toBeOnTheScreen();
  await press('Ver');
  expect(screen.getByText('Serie 1 de 2')).toBeOnTheScreen();
  expect(screen.getByText('0:57')).toBeOnTheScreen();
  await press('Volver');

  await openExercise('Fondos');
  expect(setLabels()).toEqual(['Serie 1, 12 reps, Ahora']);
  expect(screen.getByText('Cronómetro')).toBeOnTheScreen();
  expect(screen.getByText('Plancha')).toBeOnTheScreen();
  expect(screen.getByText('0:56')).toBeOnTheScreen();
  await press('Ver');
  expect(screen.getByRole('header', { name: 'Plancha' })).toBeOnTheScreen();
  expect(screen.getByText('0:55')).toBeOnTheScreen();
  await press('Volver');
  expect(screen.getByRole('header', { name: 'Elige un ejercicio' })).toBeOnTheScreen();

  // The set is also saved from the other screens.
  await wait(54);
  expect(screen.queryByText('Cronómetro')).not.toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Plancha, 1 de 2 series, En curso' }),
  ).toBeOnTheScreen();
  await openExercise('Plancha');
  await press('Iniciar serie 2');
  await press('Volver');
  await openExercise('Fondos');
  await wait(43);
  expect(screen.queryByText('Cronómetro')).not.toBeOnTheScreen();
  await press('Volver');
  expect(screen.getByRole('button', { name: 'Plancha, 2 de 2 series, Hecho' })).toBeOnTheScreen();
});

type SetValues = { time: string; weight?: string };
type ExerciseValues = {
  name: string;
  type?: 'Repeticiones' | 'Tiempo' | 'Cardio';
  /** The time is the number of reps in an exercise of that type. */
  sets: SetValues[];
  rest?: '0:15' | '1:30';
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
  await press('Iniciar Rutina A');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

async function addExercise({ name, type = 'Tiempo', sets, rest }: ExerciseValues) {
  await press('Agregar ejercicio');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('radio', { name: type }));
  await press('Continuar');
  await screen.findByRole('header', { name });
  for (const [index, { time, weight = '' }] of sets.entries()) {
    const position = index + 1;
    if (index > 0) await press('Agregar serie');
    await fireEvent.changeText(screen.getByLabelText(timeLabels[type](position)), time);
    if (type === 'Cardio') continue;
    await fireEvent.changeText(screen.getByLabelText(`Peso en kg, serie ${position}`), weight);
  }
  if (rest) await press('Más descanso');
  if (rest === '0:15') {
    for (let presses = 0; presses < 5; presses++) await press('Menos descanso');
  }
  await press('Listo');
}

const timeLabels = {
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

function timeInput() {
  return screen.getByLabelText('Tiempo, toca para escribir');
}

function weightInput() {
  return screen.getByLabelText('Peso en kg, toca para escribir');
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await wait(1);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}
