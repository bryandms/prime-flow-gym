import { scheduleNotificationAsync } from 'expo-notifications';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import {
  leaveAndReturnToApp,
  leaveApp,
  returnToApp,
  startInForeground,
} from '../test-support/app-state';
import { disconnectNetwork, reconnectNetwork, startWithNetwork } from '../test-support/network';
import {
  holdQueries,
  readFromDatabase,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import { listShownNotifications, startWithNotifications } from '../test-support/notifications';
import {
  breakDeletions,
  deleteAfterNextRead,
  getItem,
  holdDeletions,
  startSignedIn,
  startWithExpiredSession,
  startWithRejectedSession,
} from '../test-support/secure-store';
import {
  account,
  holdNextDownload,
  holdNextRenewal,
  listActiveSessions,
  listUploads,
  loseConnection,
  pauseServer,
  pauseUploads,
  serverExercises,
  serverPlannedSets,
  serverRoutineExercises,
  serverRoutines,
  serverWorkoutExercises,
  serverWorkoutIncidents,
  serverWorkouts,
  serverWorkoutSets,
  startSupabaseServer,
} from '../test-support/supabase-server';

const savedDate = '2026-01-01T00:00:00.000Z';

const SIGN_OUT = {
  title: '¿Cerrar sesión?',
  message: 'Tus datos se borrarán de este teléfono. Los recuperarás al volver a entrar.',
};

const LOST_CHANGES = {
  title: 'Hay cambios sin sincronizar',
  message: 'No se pudieron subir a tu cuenta. Si cierras sesión ahora, los perderás.',
};

const WORKOUT_IN_PROGRESS = {
  title: 'Tienes un entrenamiento en curso',
  message: 'Finalízalo o descártalo antes de cerrar sesión.',
};

const PENDING_NOTICE = 'Hay cambios sin sincronizar.';

const DATA_STILL_HERE =
  'Tus datos siguen en este teléfono, con cambios sin sincronizar. Entra para subirlos o para cerrar sesión.';

const SIGN_OUT_ERROR = 'No se pudo cerrar la sesión. Inténtalo de nuevo.';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
  startWithNotifications();
});

it('signs out and deletes everything from the phone', async () => {
  await openAppWithSavedData();
  await showNotification();

  await press('Cerrar sesión');
  await expectPanel(SIGN_OUT);
  await confirm('Cerrar sesión');

  await expectSignedOut();
  expect(listFilledTables()).toEqual([]);
  expect(listShownNotifications()).toEqual([]);
});

it('recovers everything after signing in again', async () => {
  await openAppWithSavedData();
  const dataBeforeSigningOut = readSavedData();
  await press('Cerrar sesión');
  await confirm('Cerrar sesión');
  await expectSignedOut();

  await signIn();

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  await wait(1);
  expect(readSavedData()).toEqual(dataBeforeSigningOut);
});

it('signs out only on this device', async () => {
  await openAppWithSavedData();
  expect(listActiveSessions()).toEqual(['this device', 'another device']);

  await press('Cerrar sesión');
  await confirm('Cerrar sesión');
  await expectSignedOut();

  await waitFor(() => expect(listActiveSessions()).toEqual(['another device']));
});

it('keeps everything when the sign-out is cancelled', async () => {
  await openAppWithSavedData();
  const dataBeforeCancelling = readSavedData();

  await press('Cerrar sesión');
  await expectPanel(SIGN_OUT);
  await press('Cancelar');
  await wait(1);

  expect(screen.queryByRole('header', { name: SIGN_OUT.title })).not.toBeOnTheScreen();
  expect(screen.getByText('Rutina A')).toBeOnTheScreen();
  expect(readSavedData()).toEqual(dataBeforeCancelling);
  expect(listActiveSessions()).toEqual(['this device', 'another device']);
  expect(getItem('session')).not.toBeNull();
});

it.each([
  { request: 'a download that is waiting', startRequest: startSlowDownload },
  { request: 'a download asked for while signing out', startRequest: startDownloadWhileSigningOut },
  { request: 'a session renewal', startRequest: startSlowRenewal },
  { request: 'a session renewal saved while signing out', startRequest: startRenewalSavedLate },
])(
  'stays signed out when a download or a session renewal ends late ($request)',
  async ({ startRequest }) => {
    await openAppWithSavedData();
    const endRequest = await startRequest();

    await press('Cerrar sesión');
    await confirm('Cerrar sesión');
    await wait(1);
    await endRequest();
    await wait(30);

    await expectSignedOut();
    expect(listFilledTables()).toEqual([]);

    await signIn();
    expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  },
);

it.each([
  { moment: 'after signing in', signInDuringRefusal: signInBeforeRefusal },
  { moment: 'while signing in', signInDuringRefusal: signInBeforeSlowDeletion },
])(
  'keeps the new session when an old renewal is refused ($moment)',
  async ({ signInDuringRefusal }) => {
    await openAppWithSavedData();
    startWithExpiredSession();
    const renewal = holdNextRenewal();
    await act(async () => leaveAndReturnToApp());
    await press('Cerrar sesión');
    await confirm('Cerrar sesión');
    await expectSignedOut();
    await waitFor(() => expect(listActiveSessions()).toEqual(['another device']));

    await signInDuringRefusal(() => act(async () => renewal.answer()));
    await wait(30);

    expect(getItem('session')).not.toBeNull();
    expect(screen.getByText('Rutina A')).toBeOnTheScreen();
  },
);

it.each([
  { failure: 'the data', breakSignOut: breakDataDeletion },
  { failure: 'the session', breakSignOut: breakDeletions },
])('keeps the session and the data when deleting fails ($failure)', async ({ breakSignOut }) => {
  await openAppWithSavedData();
  const dataBeforeSigningOut = readSavedData();
  const repairSignOut = breakSignOut();

  await press('Cerrar sesión');
  await confirm('Cerrar sesión');

  expect(await screen.findByText(SIGN_OUT_ERROR)).toBeOnTheScreen();
  await expectPanel(SIGN_OUT);
  await wait(1);
  expect(readSavedData()).toEqual(dataBeforeSigningOut);
  expect(getItem('session')).not.toBeNull();
  expect(screen.getByText('Rutina A')).toBeOnTheScreen();

  repairSignOut();
  await confirm('Cerrar sesión');
  await expectSignedOut();
  expect(listFilledTables()).toEqual([]);
});

it.each([
  { situation: 'failed before', leavePendingChange: createRoutineOffline },
  { situation: 'is running', leavePendingChange: createRoutineWithSlowUpload },
])(
  'uploads the pending changes before signing out (the upload $situation)',
  async ({ leavePendingChange }) => {
    await openAppWithSavedData();
    const resumeUploads = await leavePendingChange('Rutina B');

    await press('Cerrar sesión');
    await confirm('Cerrar sesión');
    await wait(1);
    await press('Cancelar');
    await expectPanel(SIGN_OUT);
    expect(listFilledTables()).toContain('outbox');
    expect(getItem('session')).not.toBeNull();
    await act(async () => resumeUploads());

    await expectSignedOut();
    expect(serverRoutines.map(({ name }) => name)).toEqual(['Rutina A', 'Rutina B']);
    expect(listFilledTables()).toEqual([]);
  },
);

it('warns before losing changes that could not be uploaded', async () => {
  await openAppWithSavedData();
  const recoverConnection = loseConnection();
  await act(async () => disconnectNetwork());
  await createRoutine('Rutina B');
  const dataBeforeSigningOut = readSavedData();

  await press('Cerrar sesión');
  await confirm('Cerrar sesión');
  await expectPanel(LOST_CHANGES);
  expect(screen.queryByRole('header', { name: SIGN_OUT.title })).not.toBeOnTheScreen();
  await press('Cancelar');
  await wait(1);
  expect(screen.queryByRole('header', { name: LOST_CHANGES.title })).not.toBeOnTheScreen();
  expect(readSavedData()).toEqual(dataBeforeSigningOut);
  expect(getItem('session')).not.toBeNull();

  await press('Cerrar sesión');
  await expectPanel(SIGN_OUT);
  await confirm('Cerrar sesión');
  await expectPanel(LOST_CHANGES);
  await press('Cerrar sesión y perder cambios');
  await expectSignedOut();
  expect(listFilledTables()).toEqual([]);

  recoverConnection();
  await act(async () => reconnectNetwork());
  await signIn();
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  await wait(1);
  expect(screen.queryByText('Rutina B')).not.toBeOnTheScreen();
  expect(serverRoutines.map(({ name }) => name)).toEqual(['Rutina A']);
});

it.each([
  { situation: 'everything is synced', signOut: signOutWithoutWaiting },
  { situation: 'there are changes', signOut: signOutLosingRoutine },
])('signs out offline with an expired session ($situation)', async ({ signOut }) => {
  await openAppWithSavedData();
  startWithExpiredSession();
  loseConnection();
  await act(async () => disconnectNetwork());

  await signOut();

  await expectSignedOut();
  expect(listFilledTables()).toEqual([]);
});

it('warns at once about pending changes when the phone is offline', async () => {
  await openAppWithSavedData();
  startWithExpiredSession();
  loseConnection();
  await act(async () => disconnectNetwork());
  await act(async () => leaveAndReturnToApp());
  await createRoutine('Rutina B');

  await press('Cerrar sesión');
  await confirm('Cerrar sesión');

  expect(screen.getByRole('header', { name: LOST_CHANGES.title })).toBeOnTheScreen();
  expect(listFilledTables()).toContain('outbox');
  expect(getItem('session')).not.toBeNull();
});

it('warns after trying to upload when the phone does not know that it has no internet', async () => {
  await openAppWithSavedData();
  loseConnection();
  await createRoutine('Rutina B');
  const previousUploads = listUploads().length;

  await press('Cerrar sesión');
  await confirm('Cerrar sesión');

  await expectPanel(LOST_CHANGES);
  expect(listUploads()).toHaveLength(previousUploads + 1);
  expect(listFilledTables()).toContain('outbox');
});

it('says that the data is still on the phone when the session is refused while signing out', async () => {
  await openAppWithSavedData();
  const recoverConnection = loseConnection();
  await createRoutine('Rutina B');
  recoverConnection();
  startWithRejectedSession();

  await press('Cerrar sesión');
  await confirm('Cerrar sesión');
  await expectSignedOut();
  await wait(30);

  expect(screen.getByText(DATA_STILL_HERE)).toBeOnTheScreen();
  expect(readFromDatabase('SELECT name FROM routines ORDER BY name')).toEqual([
    { name: 'Rutina A' },
    { name: 'Rutina B' },
  ]);

  await signIn();
  expect(await screen.findByText('Rutina B')).toBeOnTheScreen();
  await waitFor(() =>
    expect(serverRoutines.map(({ name }) => name)).toEqual(['Rutina A', 'Rutina B']),
  );
});

it('does not say that the data is still on the phone after a normal sign-out', async () => {
  await openAppWithSavedData();
  const resumeUploads = await createRoutineOffline('Rutina B');
  await press('Cerrar sesión');
  await confirm('Cerrar sesión');
  await act(async () => resumeUploads());

  await expectSignedOut();
  await wait(1);

  expect(screen.queryByText(DATA_STILL_HERE)).not.toBeOnTheScreen();
});

it('stops saying that the data is still on the phone when it is deleted later', async () => {
  await openAppWithSavedData();
  const recoverConnection = loseConnection();
  await createRoutine('Rutina B');
  await press('Cerrar sesión');
  await confirm('Cerrar sesión');
  await expectPanel(LOST_CHANGES);
  recoverConnection();
  startWithRejectedSession();
  const renewal = holdNextRenewal();
  await act(async () => leaveAndReturnToApp());

  // The session is refused during the deletion, so the sign-in screen opens before it ends.
  const resumeDeletion = holdQueries('DELETE FROM workout_incidents');
  await press('Cerrar sesión y perder cambios');
  await act(async () => renewal.answer());
  expect(await screen.findByText(DATA_STILL_HERE)).toBeOnTheScreen();
  await act(async () => resumeDeletion());
  await wait(1);

  await expectSignedOut();
  expect(listFilledTables()).toEqual([]);
  expect(screen.queryByText(DATA_STILL_HERE)).not.toBeOnTheScreen();
});

it('does not say that there are changes to sync after losing them and signing in again', async () => {
  await openAppWithSavedData();
  const recoverConnection = loseConnection();
  await createRoutine('Rutina B');
  expect(await screen.findByText(PENDING_NOTICE)).toBeOnTheScreen();
  await press('Cerrar sesión');
  await confirm('Cerrar sesión');
  await expectPanel(LOST_CHANGES);
  await press('Cerrar sesión y perder cambios');
  await expectSignedOut();

  recoverConnection();
  const firstDownload = holdNextDownload();
  await signIn();

  expect(await screen.findByText('Recuperando tus rutinas…')).toBeOnTheScreen();
  expect(screen.queryByText(PENDING_NOTICE)).not.toBeOnTheScreen();
  await act(async () => firstDownload.answer());
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it.each([
  { moment: 'before', tapSignOut: tapSignOutDuringWorkout },
  { moment: 'after', tapSignOut: startWorkoutAfterTappingSignOut },
])(
  'does not sign out during a workout (started $moment tapping the button)',
  async ({ tapSignOut }) => {
    await openAppWithSavedData();

    await tapSignOut();

    await expectPanel(WORKOUT_IN_PROGRESS);
    expect(screen.queryByRole('header', { name: SIGN_OUT.title })).not.toBeOnTheScreen();
    await press('Entendido');
    await wait(1);
    expect(screen.queryByRole('header', { name: WORKOUT_IN_PROGRESS.title })).not.toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
    expect(readFromDatabase('SELECT 1 FROM workouts WHERE finished_at IS NULL')).toHaveLength(1);
    expect(readFromDatabase('SELECT 1 FROM routines')).toHaveLength(1);
    expect(getItem('session')).not.toBeNull();
  },
);

/** One row in each table of the backup. */
async function openAppWithSavedData() {
  const dates = { created_at: savedDate, updated_at: savedDate };
  serverRoutines.push({
    id: '1',
    name: 'Rutina A',
    is_available: true,
    deleted_at: null,
    ...dates,
  });
  serverExercises.push({ id: '2', name: 'Press de banca', type: 'reps', ...dates });
  serverRoutineExercises.push({
    id: '3',
    routine_id: '1',
    exercise_id: '2',
    position: 1,
    rest_seconds: null,
    deleted_at: null,
    ...dates,
  });
  serverPlannedSets.push({
    id: '4',
    routine_exercise_id: '3',
    position: 1,
    reps: 12,
    duration_seconds: null,
    is_to_failure: false,
    weight: 20,
    weight_unit: 'kg',
    deleted_at: null,
    ...dates,
  });
  serverWorkouts.push({
    id: '5',
    routine_id: '1',
    routine_name: 'Rutina A',
    started_at: savedDate,
    finished_at: savedDate,
    deleted_at: null,
    ...dates,
  });
  serverWorkoutExercises.push({
    id: '6',
    workout_id: '5',
    exercise_id: '2',
    name: 'Press de banca',
    type: 'reps',
    position: 1,
    ...dates,
  });
  serverWorkoutSets.push({
    id: '7',
    workout_exercise_id: '6',
    position: 1,
    planned_reps: 12,
    planned_duration_seconds: null,
    is_to_failure: false,
    planned_weight: 20,
    weight_unit: 'kg',
    reps: null,
    duration_seconds: null,
    weight: null,
    completed_at: null,
    corrected_at: null,
    ...dates,
  });
  serverWorkoutIncidents.push({
    id: '8',
    workout_exercise_id: '6',
    reason: 'equipment_busy',
    notes: null,
    ...dates,
  });
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  await wait(1);
  expect(listFilledTables()).toEqual([
    'exercises',
    'planned_sets',
    'recoveries',
    'routine_exercises',
    'routines',
    'workout_exercises',
    'workout_incidents',
    'workout_sets',
    'workouts',
  ]);
}

async function signInBeforeRefusal(refuseRenewal: () => Promise<void>) {
  await signIn();
  await screen.findByText('Rutina A');
  await refuseRenewal();
}

/** The refusal arrives before the new session, but what it deletes is deleted after saving it. */
async function signInBeforeSlowDeletion(refuseRenewal: () => Promise<void>) {
  const resumeDeletions = holdDeletions();
  await refuseRenewal();
  await signIn();
  await screen.findByText('Rutina A');
  await act(async () => resumeDeletions());
}

/** Fails after the rows of other tables were deleted. */
function breakDataDeletion() {
  runOnDatabase(`
    CREATE TRIGGER fail_deletion BEFORE DELETE ON routines
    BEGIN SELECT RAISE(ABORT, 'Disk error'); END
  `);
  return () => runOnDatabase('DROP TRIGGER fail_deletion');
}

async function startSlowDownload() {
  serverRoutines.push({ ...serverRoutines[0], id: '9', name: 'Rutina B' });
  const download = holdNextDownload();
  await act(async () => leaveAndReturnToApp());
  return () => act(async () => download.answer());
}

async function startDownloadWhileSigningOut() {
  const resumeDeletions = holdDeletions();
  return async () => {
    await act(async () => leaveAndReturnToApp());
    await wait(1);
    await act(async () => resumeDeletions());
  };
}

async function startSlowRenewal() {
  startWithExpiredSession();
  const resumeServer = pauseServer();
  await act(async () => leaveAndReturnToApp());
  return () => act(async () => resumeServer());
}

async function startRenewalSavedLate() {
  const endRenewal = await startSlowRenewal();
  deleteAfterNextRead();
  return endRenewal;
}

/** Like the one of a rest that rang late, after its workout ended. */
async function showNotification() {
  await scheduleNotificationAsync({
    content: { title: 'Descanso terminado', body: 'Press de banca', data: { kind: 'restEnd' } },
    trigger: { date: new Date(Date.now() + 1_000) } as never,
  });
  await act(async () => leaveApp());
  await wait(1);
  await act(async () => returnToApp());
  await wait(1);
  expect(listShownNotifications()).toHaveLength(1);
}

/** Every table of the phone, also those that are not backed up. */
function listFilledTables() {
  const tables = readFromDatabase(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  return tables
    .map(({ name }) => String(name))
    .filter((name) => readFromDatabase(`SELECT 1 FROM ${name} LIMIT 1`).length > 0);
}

/** The rows of each table, except when they were recovered. */
function readSavedData() {
  const tables = listFilledTables().filter((name) => name !== 'recoveries');
  return tables.map((name) => ({ name, rows: readFromDatabase(`SELECT * FROM ${name}`) }));
}

async function signIn() {
  await fireEvent.changeText(screen.getByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await press('Entrar');
}

async function tapSignOutDuringWorkout() {
  await press('Iniciar Rutina A');
  await screen.findByRole('header', { name: 'Elige un ejercicio' });
  await press('Volver');
  await screen.findByRole('button', { name: 'Continuar entrenamiento' });
  await press('Cerrar sesión');
}

/** Like a start that was still being saved. */
async function startWorkoutAfterTappingSignOut() {
  await press('Cerrar sesión');
  await expectPanel(SIGN_OUT);
  runOnDatabase(`
    INSERT INTO workouts (id, routine_id, routine_name, started_at, created_at, updated_at)
    VALUES ('10', '1', 'Rutina A', '${savedDate}', '${savedDate}', '${savedDate}')
  `);
  await confirm('Cerrar sesión');
}

/** The app is trying to renew the session, which the library repeats for about 30 seconds. */
async function signOutWithoutWaiting() {
  await act(async () => leaveAndReturnToApp());
  await press('Cerrar sesión');
  await confirm('Cerrar sesión');
  await wait(1);
}

async function signOutLosingRoutine() {
  await createRoutine('Rutina B');
  await press('Cerrar sesión');
  await confirm('Cerrar sesión');
  await expectPanel(LOST_CHANGES);
  await press('Cerrar sesión y perder cambios');
  await wait(1);
}

/** The connection returns, but the next upload waits until the returned function is called. */
async function createRoutineOffline(name: string) {
  const recoverConnection = loseConnection();
  await createRoutine(name);
  recoverConnection();
  return pauseUploads();
}

async function createRoutineWithSlowUpload(name: string) {
  const resumeUploads = pauseUploads();
  await createRoutine(name);
  return resumeUploads;
}

async function createRoutine(name: string) {
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await press('Guardar rutina');
  await screen.findByText(name);
}

async function press(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name }));
}

/** The panel can repeat the label of the button that opened it, and is the last one on the screen. */
async function confirm(name: string) {
  await fireEvent.press(screen.getAllByRole('button', { name }).at(-1)!);
}

async function expectPanel({ title, message }: { title: string; message: string }) {
  expect(await screen.findByRole('header', { name: title })).toBeOnTheScreen();
  expect(screen.getByText(message)).toBeOnTheScreen();
}

async function expectSignedOut() {
  expect(await screen.findByRole('button', { name: 'Entrar' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Tus rutinas' })).not.toBeOnTheScreen();
  expect(getItem('session')).toBeNull();
}

async function wait(seconds: number) {
  await act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
}
