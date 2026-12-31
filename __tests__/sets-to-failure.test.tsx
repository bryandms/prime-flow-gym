import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import { account, startSupabaseServer } from '../test-support/supabase-server';

/** What the row of a set shows in place of its reps or time. */
const TO_FAILURE = 'Al fallo';

type TypeLabel = 'Repeticiones' | 'Tiempo';
/** The digits of the reps or the time, or the mark. */
type PlannedSet = [result: string, weight: string];

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('marks sets of reps or time as to failure', async () => {
  await openNewRoutine();
  await addExercise('Fondos', 'Repeticiones', [
    ['12', '20'],
    [TO_FAILURE, '30'],
    [TO_FAILURE, ''],
  ]);
  await addExercise('Plancha', 'Tiempo', [
    ['100', ''],
    [TO_FAILURE, '5'],
  ]);

  async function expectSavedSets() {
    await openExercise('Fondos, 3 series');
    expect(shownSets()).toEqual([
      ['12', '20'],
      [TO_FAILURE, '30'],
      [TO_FAILURE, ''],
    ]);
    await press('Volver');
    await openExercise('Plancha, 2 series');
    expect(shownSets()).toEqual([
      ['1:00', ''],
      [TO_FAILURE, '5'],
    ]);
  }

  await expectSavedSets();
  await reopenEditor();
  await expectSavedSets();
  await signInOnAnotherDevice();
  await openEditor();
  await expectSavedSets();
});

/** Leaves the editor of the routine open. */
async function openNewRoutine() {
  await renderRouter('./app', { initialUrl: '/' });
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await press('Guardar rutina');
  await openEditor();
}

async function openEditor() {
  await press('Editar Rutina A');
  await screen.findByDisplayValue('Rutina A');
}

async function reopenEditor() {
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await openEditor();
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

async function addExercise(name: string, type: TypeLabel, sets: PlannedSet[]) {
  await openNewExercise(name, type);
  await writeSets(sets);
  await press('Listo');
}

/** Leaves its sets open. */
async function openNewExercise(name: string, type: string) {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('radio', { name: type }));
  await press('Continuar');
  await screen.findByRole('header', { name });
}

/** The screen opens with its first set. */
async function writeSets(sets: PlannedSet[]) {
  for (const [index, [result, weight]] of sets.entries()) {
    const position = index + 1;
    if (index > 0) await press('Agregar serie');
    await mark(position, result === TO_FAILURE);
    if (result !== TO_FAILURE) await fireEvent.changeText(resultInput(position), result);
    await fireEvent.changeText(weightInput(position), weight);
  }
}

async function mark(position: number, isToFailure = true) {
  await fireEvent(failureSwitch(position), 'valueChange', isToFailure);
}

/** The reps or the time of each set, or its mark, and its weight. */
function shownSets() {
  return screen.getAllByLabelText(/^Peso en (kg|lb), serie \d+$/).map((weight, index) => {
    const position = index + 1;
    const isToFailure = failureSwitch(position).props.value;
    const input = screen.queryByLabelText(resultLabel(position));
    return [isToFailure && !input ? TO_FAILURE : input?.props.value, weight.props.value];
  });
}

function failureSwitch(position: number) {
  return screen.getByRole('switch', { name: `Al fallo, serie ${position}` });
}

function resultInput(position: number) {
  return screen.getByLabelText(resultLabel(position));
}

function resultLabel(position: number) {
  return new RegExp(`^(Repeticiones|Tiempo), serie ${position}$`);
}

function weightInput(position: number) {
  return screen.getByLabelText(new RegExp(`^Peso en (kg|lb), serie ${position}$`));
}

/** The label can include what the row says after the name. */
async function openExercise(label: string) {
  const [name] = label.split(', ');
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${label}`) }));
  await screen.findByRole('header', { name });
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}
