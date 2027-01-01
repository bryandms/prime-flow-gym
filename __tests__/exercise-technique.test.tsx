import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import {
  holdQueries,
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { startWithNotifications } from '../test-support/notifications';
import { returnToVersionWithoutTechnique } from '../test-support/previous-versions';
import { startSignedIn, startSignedOut } from '../test-support/secure-store';
import {
  account,
  loseConnection,
  serverExercises,
  serverRoutineExercises,
  serverRoutines,
  startSupabaseServer,
} from '../test-support/supabase-server';

const INSTRUCTIONS = 'Baja la barra al pecho con control.\nEmpuja sin despegar la espalda.';
const VIDEO_LINK = 'https://youtu.be/press-de-banca';
const NOTES = 'Banco en la posición 3';

type Technique = { instructions?: string; videoLink?: string; notes?: string };

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
  startWithNotifications();
  jest.mocked(Linking.openURL).mockReset().mockResolvedValue(undefined);
});

it('creates an exercise with instructions, notes and video', async () => {
  await openApp();
  await goOffline();
  await createRoutine('Rutina A');

  await createExercise('Press de banca', {
    instructions: ` ${INSTRUCTIONS}\n`,
    videoLink: ` ${VIDEO_LINK} `,
    notes: ` ${NOTES} `,
  });

  await reopenApp();
  await openTechnique('Rutina A', 'Press de banca');
  expect(shownTechnique()).toEqual([INSTRUCTIONS, VIDEO_LINK, NOTES]);
});

it('creates an exercise without them', async () => {
  await openApp();
  await createRoutine('Rutina A');

  await createExercise('Press de banca', { instructions: ' \n ', videoLink: '  ' });

  expect(readFromDatabase('SELECT name, instructions, video_url, notes FROM exercises')).toEqual([
    { name: 'Press de banca', instructions: null, video_url: null, notes: null },
  ]);
  await press('Volver');
  await openTechnique('Rutina A', 'Press de banca');
  expect(shownTechnique()).toEqual(['', '', '']);
});

it('rejects a video that is not a web link', async () => {
  const errorMessage = 'Escribe un enlace que empiece por https://.';
  await openApp();
  await createRoutine('Rutina A');
  await openNewExercise();
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Press de banca');

  const invalidLinks = [
    'youtu.be/press-de-banca',
    'Mira esto: https://youtu.be/press-de-banca',
    'https://youtu.be/press de banca',
    'https://',
    'javascript:alert(1)',
    'file:///sdcard/video.mp4',
    'intent://video#Intent;end',
  ];
  for (const invalidLink of invalidLinks) {
    await writeTechnique({ videoLink: invalidLink });
    await press('Continuar');
    expect([invalidLink, screen.queryByText(errorMessage)]).toEqual([
      invalidLink,
      expect.anything(),
    ]);
    expect(screen.getByRole('header', { name: 'Nuevo ejercicio' })).toBeOnTheScreen();
    await writeTechnique({ videoLink: '' });
    expect(screen.queryByText(errorMessage)).not.toBeOnTheScreen();
  }

  await writeTechnique({ videoLink: 'HTTP://example.com/video' });
  await press('Continuar');
  await saveOnlySet('Press de banca');
  expect(readFromDatabase('SELECT video_url FROM exercises')).toEqual([
    { video_url: 'HTTP://example.com/video' },
  ]);
});

it('rejects texts longer than their limits', async () => {
  const longTextError = 'Escribe 2.000 caracteres como máximo.';
  const longNotesError = 'Escribe 500 caracteres como máximo.';
  const linkStart = 'https://example.com/';
  const longest = {
    instructions: 'a'.repeat(2_000),
    videoLink: linkStart.padEnd(2_000, 'a'),
    notes: 'a'.repeat(500),
  };
  await openApp();
  await createRoutine('Rutina A');
  await openNewExercise();
  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Press de banca');

  await writeTechnique({
    instructions: `${longest.instructions}a`,
    videoLink: `${longest.videoLink}a`,
    notes: `${longest.notes}a`,
  });
  await press('Continuar');
  expect(screen.getAllByText(longTextError)).toHaveLength(2);
  expect(screen.getByText(longNotesError)).toBeOnTheScreen();

  await writeTechnique(longest);
  expect(screen.queryByText(longTextError)).not.toBeOnTheScreen();
  expect(screen.queryByText(longNotesError)).not.toBeOnTheScreen();
  await press('Continuar');
  await saveOnlySet('Press de banca');
  expect(readFromDatabase('SELECT instructions, video_url, notes FROM exercises')).toEqual([
    { instructions: longest.instructions, video_url: longest.videoLink, notes: longest.notes },
  ]);
});

it('adds and changes them in a saved exercise, in every routine', async () => {
  await openApp();
  await goOffline();
  await createRoutine('Rutina A');
  await createExercise('Press de banca');
  await press('Volver');
  await createRoutine('Rutina B');
  await reuseExercise('Press de banca');

  await openExercise('Press de banca');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '9');
  await press('Técnica y video');
  expect(screen.getByText('Los cambios se ven en todas las rutinas.')).toBeOnTheScreen();
  await writeTechnique({ instructions: INSTRUCTIONS, videoLink: VIDEO_LINK });
  await press('Guardar');
  // Returns to the exercise, with what was not saved yet.
  expect(screen.getByLabelText('Repeticiones, serie 1')).toHaveDisplayValue('9');

  await reopenApp();
  await openTechnique('Rutina A', 'Press de banca');
  expect(shownTechnique()).toEqual([INSTRUCTIONS, VIDEO_LINK, '']);
  await writeTechnique({ instructions: 'Codos a 45 grados', videoLink: ' ', notes: NOTES });
  await press('Guardar');

  await reopenApp();
  await openTechnique('Rutina B', 'Press de banca');
  expect(shownTechnique()).toEqual(['Codos a 45 grados', '', NOTES]);
});

it('keeps what was written when saving fails', async () => {
  const errorMessage = 'No se pudo guardar la técnica. Inténtalo de nuevo.';
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', { notes: NOTES });
  await press('Volver');
  await openTechnique('Rutina A', 'Press de banca');
  await writeTechnique({ instructions: INSTRUCTIONS, videoLink: VIDEO_LINK });
  runOnDatabase(`
    CREATE TRIGGER reject_technique BEFORE UPDATE ON exercises
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await press('Guardar');

  expect(screen.getByText(errorMessage)).toBeOnTheScreen();
  expect(shownTechnique()).toEqual([INSTRUCTIONS, VIDEO_LINK, NOTES]);
  expect(readFromDatabase('SELECT instructions, notes FROM exercises')).toEqual([
    { instructions: null, notes: NOTES },
  ]);

  runOnDatabase('DROP TRIGGER reject_technique');
  await press('Guardar');
  expect(screen.queryByText(errorMessage)).not.toBeOnTheScreen();
  await press('Técnica y video');
  expect(shownTechnique()).toEqual([INSTRUCTIONS, VIDEO_LINK, NOTES]);
});

it('shows instructions and notes during a workout without losing the typed set', async () => {
  await openApp();
  await goOffline();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', { instructions: INSTRUCTIONS, notes: NOTES });
  await createExercise('Fondos', { notes: 'Con banda' });
  await press('Volver');
  await startWorkout();
  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(), '9');

  await press('Técnica');
  expect(screen.getByRole('header', { name: 'Técnica' })).toBeOnTheScreen();
  expect(screen.getByText('Instrucciones')).toBeOnTheScreen();
  expect(screen.getByText(INSTRUCTIONS)).toBeOnTheScreen();
  expect(screen.getByText('Notas')).toBeOnTheScreen();
  expect(screen.getByText(NOTES)).toBeOnTheScreen();
  await press('Cerrar');

  expect(screen.queryByText(INSTRUCTIONS)).not.toBeOnTheScreen();
  expect(repsInput()).toHaveDisplayValue('9');
  await press('Completar serie 1');
  expect(screen.getByLabelText('Serie 1, 9 reps × 20 kg, Hecha')).toBeOnTheScreen();
  // It is done, and its technique can still be read.
  await press('Técnica');
  expect(screen.getByText(NOTES)).toBeOnTheScreen();
  await press('Cerrar');
  await press('Volver');

  await openExercise('Fondos');
  await press('Omitir');
  await fireEvent.press(screen.getByRole('radio', { name: 'Equipo ocupado' }));
  await press('Omitir ejercicio');
  await openExercise('Fondos');
  expect(screen.getByText('Omitido: equipo ocupado')).toBeOnTheScreen();
  await press('Técnica');
  expect(screen.getByText('Con banda')).toBeOnTheScreen();
  expect(screen.queryByText('Instrucciones')).not.toBeOnTheScreen();
});

it('opens the video, and says when it cannot', async () => {
  const errorMessage = 'No se pudo abrir el video. Inténtalo de nuevo.';
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', { videoLink: VIDEO_LINK });
  await press('Volver');
  await startWorkout();
  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(), '9');

  // Like Android without an app for links.
  jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error('Could not open URL'));
  await press('Video');
  expect(screen.getByText(errorMessage)).toBeOnTheScreen();

  await press('Video');
  expect(screen.queryByText(errorMessage)).not.toBeOnTheScreen();
  expect(jest.mocked(Linking.openURL).mock.calls).toEqual([[VIDEO_LINK], [VIDEO_LINK]]);
  await returnToApp();
  expect(repsInput()).toHaveDisplayValue('9');
});

it('shows no buttons for what the exercise does not have', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Sin técnica');
  await createExercise('Con notas', { notes: NOTES });
  await createExercise('Con video', { videoLink: VIDEO_LINK });
  await createTimedExercise('Plancha', { instructions: INSTRUCTIONS, videoLink: VIDEO_LINK });
  await press('Volver');
  await startWorkout();

  await openExercise('Sin técnica');
  expect(exerciseActions()).toEqual(['Omitir']);
  await press('Completar serie 1');
  expect(exerciseActions()).toEqual([]);
  await press('Volver');
  await openExercise('Con notas');
  expect(exerciseActions()).toEqual(['Técnica', 'Omitir']);
  await press('Volver');
  await openExercise('Con video');
  expect(exerciseActions()).toEqual(['Video', 'Omitir']);
  await press('Completar serie 1');
  expect(exerciseActions()).toEqual(['Video']);
  await press('Volver');
  await openExercise('Plancha');
  expect(exerciseActions()).toEqual(['Técnica', 'Video', 'Omitir']);

  await press('Iniciar serie 1');
  expect(exerciseActions()).toEqual([]);
  await press('Terminar y guardar 0:01');
  expect(exerciseActions()).toEqual(['Técnica', 'Video']);
});

it('keeps the copy of the workout when the exercise changes later', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', { instructions: INSTRUCTIONS, videoLink: VIDEO_LINK });
  await press('Volver');
  await startWorkout();
  await reopenApp();
  await openTechnique('Rutina A', 'Press de banca');
  await writeTechnique({ instructions: '', videoLink: '', notes: NOTES });
  await press('Guardar');

  await reopenApp();
  await press('Continuar entrenamiento');
  await openExercise('Press de banca');
  await press('Técnica');
  expect(screen.getByText(INSTRUCTIONS)).toBeOnTheScreen();
  expect(screen.queryByText(NOTES)).not.toBeOnTheScreen();
  await press('Cerrar');
  await press('Video');
  expect(Linking.openURL).toHaveBeenLastCalledWith(VIDEO_LINK);
  await press('Completar serie 1');
  await press('Finalizar');
  await press('Listo');

  await startWorkout();
  await openExercise('Press de banca');
  expect(exerciseActions()).toEqual(['Técnica', 'Omitir']);
  await press('Técnica');
  expect(screen.getByText(NOTES)).toBeOnTheScreen();
  expect(screen.queryByText(INSTRUCTIONS)).not.toBeOnTheScreen();
});

it('backs up and recovers them on another device', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', { instructions: INSTRUCTIONS });
  await press('Volver');
  const recoverConnection = await goOffline();
  await openTechnique('Rutina A', 'Press de banca');
  await writeTechnique({ videoLink: VIDEO_LINK, notes: NOTES });
  await press('Guardar');
  await recoverConnection();
  expect(serverExercises).toEqual([
    expect.objectContaining({
      name: 'Press de banca',
      instructions: INSTRUCTIONS,
      video_url: VIDEO_LINK,
      notes: NOTES,
    }),
  ]);
  expect(readFromDatabase('SELECT * FROM outbox')).toEqual([]);

  await signInOnAnotherDevice();
  await openTechnique('Rutina A', 'Press de banca');
  expect(shownTechnique()).toEqual([INSTRUCTIONS, VIDEO_LINK, NOTES]);

  await reopenApp();
  await wait(1);
  changeElsewhere({ instructions: 'Codos a 45 grados', video_url: null });
  await returnToApp();
  await openTechnique('Rutina A', 'Press de banca');
  expect(shownTechnique()).toEqual(['Codos a 45 grados', '', NOTES]);
});

it('keeps the newest change when two devices change them', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', { instructions: INSTRUCTIONS });
  await press('Volver');
  // Downloads its own changes, so the next download does not bring them again.
  await returnToApp();

  const recoverConnection = await goOffline();
  await changeNotes('Cambio anterior');
  changeElsewhere({ notes: 'Cambio posterior' });
  await recoverConnection();
  await reopenApp();
  await openTechnique('Rutina A', 'Press de banca');
  expect(shownTechnique()).toEqual([INSTRUCTIONS, '', 'Cambio posterior']);
  expect(serverExercises[0].notes).toBe('Cambio posterior');

  await reopenApp();
  const recoverAgain = await goOffline();
  changeElsewhere({ notes: 'Cambio anterior' });
  await changeNotes('Cambio posterior de este teléfono');
  await recoverAgain();
  await reopenApp();
  await openTechnique('Rutina A', 'Press de banca');
  expect(shownTechnique()).toEqual([INSTRUCTIONS, '', 'Cambio posterior de este teléfono']);
  expect(serverExercises[0].notes).toBe('Cambio posterior de este teléfono');
});

it('keeps what the user is writing when a download arrives', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca', { instructions: INSTRUCTIONS, notes: NOTES });
  await press('Volver');
  await openTechnique('Rutina A', 'Press de banca');
  await writeTechnique({ notes: 'Banco en la posición 4' });

  changeElsewhere({
    instructions: 'Codos a 45 grados',
    video_url: VIDEO_LINK,
    notes: 'Banco en la posición 5',
  });
  await returnToApp();
  expect(shownTechnique()).toEqual(['Codos a 45 grados', VIDEO_LINK, 'Banco en la posición 4']);

  // This one is saved on the phone, but the screen does not show it before the user saves.
  const showDownload = holdQueries('AS videoUrl');
  changeElsewhere({ instructions: 'Codos a 60 grados' });
  await returnToApp();
  expect(shownTechnique()[0]).toBe('Codos a 45 grados');
  await press('Guardar');
  showDownload();
  await wait(1);
  expect(serverExercises).toEqual([
    expect.objectContaining({
      instructions: 'Codos a 60 grados',
      video_url: VIDEO_LINK,
      notes: 'Banco en la posición 4',
    }),
  ]);
});

it('says when the exercise or its routine was removed on another device', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca');
  await press('Volver');
  await openTechnique('Rutina A', 'Press de banca');
  const now = new Date().toISOString();

  Object.assign(serverRoutineExercises[0], { updated_at: now, deleted_at: now });
  await returnToApp();
  expect(screen.getByText('Este ejercicio se quitó en otro dispositivo.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Guardar' })).not.toBeOnTheScreen();

  Object.assign(serverRoutines[0], { updated_at: now, deleted_at: now });
  await returnToApp();
  expect(screen.getByText('Esta rutina se eliminó en otro dispositivo.')).toBeOnTheScreen();
});

it('keeps workouts and pending changes when updating from the previous version', async () => {
  await openApp();
  await createRoutine('Rutina A');
  await createExercise('Press de banca');
  await press('Volver');
  // The previous version downloads this change without the technique, and its cursor goes past it.
  changeElsewhere({ instructions: INSTRUCTIONS, video_url: VIDEO_LINK, notes: NOTES });
  await returnToApp();
  const recoverConnection = await goOffline();
  await createRoutine('Rutina B');
  await createExercise('Fondos');
  await press('Volver');
  await startWorkout();
  await openExercise('Press de banca');
  await fireEvent.changeText(repsInput(), '9');
  await press('Completar serie 1');
  await screen.unmount();
  returnToVersionWithoutTechnique();

  await openApp();
  await press('Continuar entrenamiento');
  await openExercise('Press de banca');
  expect(screen.getByLabelText('Serie 1, 9 reps × 20 kg, Hecha')).toBeOnTheScreen();
  expect(exerciseActions()).toEqual([]);
  expect(serverRoutines.map(({ name }) => name)).toEqual(['Rutina A']);
  await recoverConnection();
  expect(serverRoutines.map(({ name }) => name)).toEqual(['Rutina A', 'Rutina B']);
  expect(serverExercises.map(({ name }) => name)).toEqual(['Press de banca', 'Fondos']);

  // The workout keeps the copy of when it started.
  expect(exerciseActions()).toEqual([]);
  await press('Finalizar');
  await press('Listo');
  await openTechnique('Rutina A', 'Press de banca');
  expect(shownTechnique()).toEqual([INSTRUCTIONS, VIDEO_LINK, NOTES]);
  await press('Volver');
  await press('Volver');
  await press('Volver');
  await startWorkout();
  await openExercise('Press de banca');
  expect(exerciseActions()).toEqual(['Técnica', 'Video', 'Omitir']);
});

async function openApp() {
  await renderRouter('./app', { initialUrl: '/' });
}

async function reopenApp() {
  await screen.unmount();
  await openApp();
}

/** Also waits until the download ends. */
async function returnToApp() {
  await act(async () => leaveAndReturnToApp());
  await wait(1);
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

/** Leaves the list of routines open. */
async function signInOnAnotherDevice() {
  await screen.unmount();
  startWithEmptyDatabase();
  startSignedOut();
  await openApp();
  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await press('Entrar');
}

type ServerTechnique = { instructions?: string; video_url?: string | null; notes?: string };

/** Another device saves that change now, and it is already uploaded. */
function changeElsewhere(technique: ServerTechnique) {
  Object.assign(serverExercises[0], technique, { updated_at: new Date().toISOString() });
}

/** From the list of routines. Leaves its editor open. */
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

/** From the editor of a routine, where it returns. Each exercise has one set of 12 reps × 20 kg. */
async function createExercise(name: string, technique: Technique = {}) {
  await openNewExercise();
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await writeTechnique(technique);
  await press('Continuar');
  await saveOnlySet(name);
}

/** From the editor of a routine, where it returns. It has one set of 1:00. */
async function createTimedExercise(name: string, technique: Technique) {
  await openNewExercise();
  await fireEvent.changeText(screen.getByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('radio', { name: 'Tiempo' }));
  await writeTechnique(technique);
  await press('Continuar');
  await fireEvent.changeText(screen.getByLabelText('Tiempo, serie 1'), '100');
  await press('Listo');
}

/** From the editor of a routine, where it returns. */
async function reuseExercise(name: string) {
  await press('Agregar ejercicio');
  await openExercise(name);
  await saveOnlySet(name);
}

async function openNewExercise() {
  await press('Agregar ejercicio');
  await press('Crear ejercicio nuevo');
  await screen.findByRole('header', { name: 'Nuevo ejercicio' });
}

async function saveOnlySet(exerciseName: string) {
  await screen.findByRole('header', { name: exerciseName });
  await fireEvent.changeText(screen.getByLabelText('Repeticiones, serie 1'), '12');
  await fireEvent.changeText(screen.getByLabelText('Peso en kg, serie 1'), '20');
  await press('Listo');
  await screen.findByRole('header', { name: 'Editar rutina' });
}

async function writeTechnique({ instructions, videoLink, notes }: Technique) {
  if (instructions !== undefined) await fireEvent.changeText(instructionsInput(), instructions);
  if (videoLink !== undefined) await fireEvent.changeText(videoLinkInput(), videoLink);
  if (notes !== undefined) await fireEvent.changeText(notesInput(), notes);
}

/** From the list of routines. */
async function openTechnique(routineName: string, exerciseName: string) {
  await openEditor(routineName);
  await openExercise(exerciseName);
  await press('Técnica y video');
  await screen.findByRole('header', { name: 'Técnica y video' });
}

/** From the list of routines, where it returns. */
async function changeNotes(notes: string) {
  await openTechnique('Rutina A', 'Press de banca');
  await writeTechnique({ notes });
  await press('Guardar');
  await press('Volver');
  await press('Volver');
}

/** From the editor of a routine or the list of exercises of a workout. */
async function openExercise(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
}

async function startWorkout() {
  await press('Iniciar Rutina A');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
}

/** The buttons under the name of the exercise, from left to right. */
function exerciseActions() {
  return screen
    .queryAllByRole('button', { name: /^(Técnica|Video|Omitir)$/ })
    .map(({ props }) => props.accessibilityLabel);
}

function repsInput() {
  return screen.getByLabelText('Repeticiones, toca para escribir');
}

/** What the fields have, from top to bottom. */
function shownTechnique() {
  return [instructionsInput(), videoLinkInput(), notesInput()].map((input) => input.props.value);
}

function instructionsInput() {
  return screen.getByLabelText('Instrucciones (opcional)');
}

function videoLinkInput() {
  return screen.getByLabelText('Enlace del video (opcional)');
}

function notesInput() {
  return screen.getByLabelText('Notas (opcional)');
}

/** Lets a save end, and also the time when the buttons ignore presses after it. */
async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await wait(1);
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}
