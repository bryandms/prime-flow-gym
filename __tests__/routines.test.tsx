import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { openDatabaseAsync } from 'expo-sqlite';
import { ScrollView, StyleSheet } from 'react-native';

import { migrateDatabase } from '@/_app/database/migrate-database';
import { colors } from '@/shared/ui';

import {
  account,
  countDownloads,
  lastDownload,
  limitRequests,
  listUploads,
  loseConnection,
  loseReplies,
  pauseServer,
  pauseUploads,
  serverRoutines,
  silenceServer,
  startSupabaseServer,
} from '../test-support/supabase-server';
import { leaveAndReturnToApp, startInForeground } from '../test-support/app-state';
import {
  connectWithoutInternet,
  disconnectNetwork,
  reconnectNetwork,
  startWithNetwork,
} from '../test-support/network';
import {
  interruptMigrations,
  pauseQueries,
  runOnDatabase,
  startWithEmptyDatabase,
} from '../test-support/node-sqlite';
import {
  damageStoredValues,
  startSignedIn,
  startSignedOut,
  startWithExpiredSession,
  startWithRejectedSession,
} from '../test-support/secure-store';

const OFFLINE_NOTICE = 'Sin conexión. Tus cambios están guardados en el teléfono.';
const PENDING_NOTICE = 'Hay cambios sin sincronizar.';

const backedUpRoutine = {
  id: '1',
  name: 'Rutina A',
  is_available: true,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  deleted_at: null,
};

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('opens normally after the first launch was interrupted', async () => {
  const resumeMigrations = interruptMigrations();
  const database = await openDatabaseAsync('prime-flow-gym.db');
  await expect(migrateDatabase(database)).rejects.toThrow();
  await database.closeAsync();
  resumeMigrations();

  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Aún no tienes rutinas.')).toBeOnTheScreen();
});

it('shows a message and a way to create a routine when there are none', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Aún no tienes rutinas.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear rutina' })).toBeOnTheScreen();
});

it('opens a screen to name the routine', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));

  expect(await screen.findByRole('header', { name: 'Nueva rutina' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Nombre')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Guardar rutina' })).toBeOnTheScreen();
});

it('returns to the list and shows the routine after saving it', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  await createRoutine('Rutina A');

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(screen.queryByText('Aún no tienes rutinas.')).not.toBeOnTheScreen();
});

it('shows the newest routine first', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');
  await act(async () => jest.advanceTimersByTime(1_000));
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');

  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B', 'Rutina A']);
});

it('does not save a blank name and shows why', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  await createRoutine('   ');

  expect(await screen.findByText('Escribe un nombre para la rutina.')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(await screen.findByText('Aún no tienes rutinas.')).toBeOnTheScreen();
});

it('removes spaces around the name when saving', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  await createRoutine('  Rutina A  ');

  await screen.findByText('Rutina A');
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina A']);
});

it('saves the routine only once when the button is pressed twice', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');

  const saveButton = screen.getByRole('button', { name: 'Guardar rutina' });
  const resumeQueries = pauseQueries();
  await fireEvent.press(saveButton);
  await fireEvent.press(saveButton);
  await act(async () => resumeQueries());

  await screen.findByRole('header', { name: 'Tus rutinas' });
  expect(await screen.findAllByText('Rutina A')).toHaveLength(1);
});

it('shows that the routine is being saved', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');

  const resumeQueries = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));

  expect(screen.getByRole('button', { name: 'Guardando…' })).toBeBusy();

  await act(async () => resumeQueries());
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('keeps the name and shows an error when saving fails', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  runOnDatabase(`
    CREATE TRIGGER reject_routines BEFORE INSERT ON routines
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await createRoutine('Rutina A');

  expect(
    await screen.findByText('No se pudo guardar la rutina. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(screen.getByDisplayValue('Rutina A')).toBeOnTheScreen();
});

it('shows an error and a way to retry when routines cannot be loaded', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');

  runOnDatabase('ALTER TABLE routines RENAME TO unreachable_routines');
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Volver' }));

  expect(await screen.findByText('No se pudieron cargar tus rutinas.')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();

  runOnDatabase('ALTER TABLE unreachable_routines RENAME TO routines');
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron cargar tus rutinas.')).not.toBeOnTheScreen();
});

it('still shows every routine after closing and reopening the app', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');
  await act(async () => jest.advanceTimersByTime(1_000));
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');

  await screen.unmount();
  expect(screen.queryByText('Rutina B')).not.toBeOnTheScreen();
  await renderRouter('./app', { initialUrl: '/' });

  await screen.findByText('Rutina B');
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B', 'Rutina A']);
});

it('loads the next routines at the end of the list until all are shown once', async () => {
  await openAppWithRoutines(45);

  const resumeQueries = pauseQueries();
  await scrollTo(1_100);
  expect(screen.getByText('Rutina 26')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina 25')).not.toBeOnTheScreen();
  await act(async () => resumeQueries());

  expect(await routineNamesInWholeList()).toEqual(routineNamesFromNewest(45));
});

it('does not repeat or miss routines created at the same moment across pages', async () => {
  await openAppWithRoutines(45, () => '2026-01-01T00:00:00.000Z');

  const names = await routineNamesInWholeList();
  expect(names.sort().reverse()).toEqual(routineNamesFromNewest(45));
});

it('keeps the loaded routines and offers a retry when the next page fails', async () => {
  await openAppWithRoutines(45);

  runOnDatabase('ALTER TABLE routines RENAME TO unreachable_routines');
  await scrollTo(1_100);
  expect(await screen.findByText('No se pudieron cargar más rutinas.')).toBeOnTheScreen();
  expect(screen.getByText('Rutina 26')).toBeOnTheScreen();

  runOnDatabase('ALTER TABLE unreachable_routines RENAME TO routines');
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await routineNamesInWholeList()).toEqual(routineNamesFromNewest(45));
  expect(screen.queryByText('No se pudieron cargar más rutinas.')).not.toBeOnTheScreen();
});

it('shows an error and a way to retry when the database cannot be opened', async () => {
  const resumeMigrations = interruptMigrations();
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('No se pudieron abrir tus datos.')).toBeOnTheScreen();

  resumeMigrations();
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await screen.findByText('Aún no tienes rutinas.')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron abrir tus datos.')).not.toBeOnTheScreen();
});

it('stays on the form until saving ends', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');

  const resumeQueries = pauseQueries();
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(screen.getByRole('header', { name: 'Nueva rutina' })).toBeOnTheScreen();

  await act(async () => resumeQueries());
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('returns to the list when the form was opened from a link', async () => {
  await renderRouter('./app', { initialUrl: '/routines/new' });

  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('keeps the loaded routines when coming back without creating one', async () => {
  await openAppWithRoutines(45);
  await scrollTo(1_100);
  await scrollTo(2_500);
  expect(screen.getByText('Rutina 15')).toBeOnTheScreen();

  const listScroll = watchListScroll();
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  const resumeQueries = pauseQueries({ after: 1 });
  await fireEvent.press(await screen.findByRole('button', { name: 'Volver' }));

  expect(await screen.findByText('Rutina 15')).toBeOnTheScreen();
  expect(listScroll).not.toHaveBeenCalled();
  await act(async () => resumeQueries());
});

it('scrolls to the top after creating a routine', async () => {
  await openAppWithRoutines(45);
  await scrollTo(1_100);
  await scrollTo(2_500);

  const listScroll = watchListScroll();
  await createRoutine('Rutina 46');
  await screen.findByRole('header', { name: 'Tus rutinas' });

  await waitFor(() =>
    expect(listScroll).toHaveBeenLastCalledWith(expect.objectContaining({ y: 0 })),
  );
});

it('saves the routine from the keyboard', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');

  await fireEvent(screen.getByLabelText('Nombre'), 'submitEditing');

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('saves only once when the keyboard is pressed again while saving', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');

  const resumeQueries = pauseQueries();
  await fireEvent(screen.getByLabelText('Nombre'), 'submitEditing');
  await fireEvent(screen.getByLabelText('Nombre'), 'submitEditing');
  await act(async () => resumeQueries());

  await screen.findByRole('header', { name: 'Tus rutinas' });
  expect(await screen.findAllByText('Rutina A')).toHaveLength(1);
});

it('highlights the name field when it has an error', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  expect(await screen.findByLabelText('Nombre')).not.toHaveStyle({ borderColor: colors.error });

  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));

  await screen.findByText('Escribe un nombre para la rutina.');
  expect(screen.getByLabelText('Nombre')).toHaveStyle({ borderColor: colors.error });
});

it('announces errors to screen readers', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));

  await fireEvent.press(await screen.findByRole('button', { name: 'Guardar rutina' }));

  expect(await screen.findByText('Escribe un nombre para la rutina.')).toHaveProp(
    'accessibilityLiveRegion',
    'polite',
  );
});

it('backs up a routine after creating it', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');

  await waitFor(() =>
    expect(serverRoutines).toEqual([expect.objectContaining({ name: 'Rutina A' })]),
  );
});

it('backs up routines created before this version when the app opens', async () => {
  startWithPreviousVersion();

  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  await waitFor(() =>
    expect(serverRoutines.map((routine) => routine.name).sort()).toEqual(['Rutina A', 'Rutina B']),
  );
});

it('saves a routine offline and backs it up the next time the app opens with internet', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  loseConnection();

  await createRoutine('Rutina A');
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  await screen.unmount();

  startSupabaseServer();
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  await waitFor(() =>
    expect(serverRoutines).toEqual([expect.objectContaining({ name: 'Rutina A' })]),
  );
});

it('returns to the list without waiting for the backup', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  const resumeServer = pauseServer();

  await createRoutine('Rutina A');

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(serverRoutines).toEqual([]);

  await act(async () => resumeServer());
  await waitFor(() =>
    expect(serverRoutines).toEqual([expect.objectContaining({ name: 'Rutina A' })]),
  );
});

it('does not duplicate a routine when the reply to its upload was lost', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  const recoverReplies = loseReplies();
  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');
  await waitFor(() => expect(serverRoutines).toHaveLength(1));

  recoverReplies();
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');

  await waitFor(() =>
    expect(serverRoutines.map((routine) => routine.name)).toEqual(['Rutina A', 'Rutina B']),
  );
});

it('recovers every routine once and in the same order on another device', async () => {
  await openAppWithRoutines(45);
  await waitFor(() => expect(serverRoutines).toHaveLength(45));
  await screen.unmount();

  await signInOnAnotherDevice();

  await screen.findByText('Rutina 45');
  expect(await routineNamesInWholeList()).toEqual(routineNamesFromNewest(45));
});

it('downloads the routines only once', async () => {
  serverRoutines.push(backedUpRoutine);
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  expect(lastDownload().routines).toHaveLength(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Volver' }));
  await screen.findByText('Rutina A');
  expect(countDownloads()).toBe(1);
  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(countDownloads()).toBe(2);
  expect(lastDownload().routines).toEqual([]);
});

it('shows that routines are loading while they download', async () => {
  serverRoutines.push(backedUpRoutine);
  const resumeServer = pauseServer();
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Recuperando tus rutinas…')).toBeOnTheScreen();
  expect(screen.queryByText('Aún no tienes rutinas.')).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear rutina' })).toBeOnTheScreen();

  await act(async () => resumeServer());
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByText('Recuperando tus rutinas…')).not.toBeOnTheScreen();
});

it('shows an error and recovers the routines after retrying when the download fails', async () => {
  loseConnection();
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
  expect(screen.queryByText('Aún no tienes rutinas.')).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear rutina' })).toBeOnTheScreen();

  startSupabaseServer();
  serverRoutines.push(backedUpRoutine);
  const resumeServer = pauseServer();
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByText('Recuperando tus rutinas…')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();

  await act(async () => resumeServer());
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('resumes the recovery on the next launch when it was interrupted', async () => {
  pauseServer();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Recuperando tus rutinas…');
  await screen.unmount();

  startSupabaseServer();
  serverRoutines.push(backedUpRoutine);
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('does not duplicate routines when the recovery is repeated', async () => {
  serverRoutines.push(backedUpRoutine);
  const resumeServer = pauseServer();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Recuperando tus rutinas…');
  runOnDatabase(`
    CREATE TRIGGER interrupt_recovery BEFORE INSERT ON recoveries
    BEGIN SELECT RAISE(ABORT, 'app closed'); END;
  `);
  await act(async () => resumeServer());
  await screen.findByText('No se pudieron recuperar tus rutinas.');
  await screen.unmount();

  runOnDatabase('DROP TRIGGER interrupt_recovery');
  serverRoutines.push({
    ...backedUpRoutine,
    id: '2',
    name: 'Rutina B',
    created_at: '2026-01-02T00:00:00.000Z',
  });
  await renderRouter('./app', { initialUrl: '/' });

  await screen.findByText('Rutina B');
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B', 'Rutina A']);
});

it('keeps showing the routines on the device when the download fails', async () => {
  startWithPreviousVersion();
  loseConnection();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  // The one of opening the app and the one of the list.
  expect(countDownloads()).toBe(2);
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B', 'Rutina A']);
  expect(screen.getByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear rutina' })).toBeOnTheScreen();

  await act(async () => disconnectNetwork());
  expect(screen.getByText(OFFLINE_NOTICE)).toBeOnTheScreen();
  expect(screen.getByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
});

it('keeps showing the recovery error after creating a routine', async () => {
  const recoverRequests = loseConnection();
  serverRoutines.push({ ...backedUpRoutine, name: 'Rutina B' });
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('No se pudieron recuperar tus rutinas.');

  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(countDownloads()).toBe(3);
  expect(screen.getByText('Rutina A')).toBeOnTheScreen();
  expect(screen.getByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
  expect(screen.getByText(PENDING_NOTICE)).toBeOnTheScreen();

  recoverRequests();
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
  await screen.findByText('Rutina B');
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina A', 'Rutina B']);
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();
});

it('shows that routines are being recovered under the ones on the phone', async () => {
  startWithPreviousVersion();
  const recoverRequests = loseConnection();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('No se pudieron recuperar tus rutinas.');
  expect(screen.queryByText('Recuperando tus rutinas…')).not.toBeOnTheScreen();

  recoverRequests();
  const resumeServer = pauseServer();
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await screen.findByText('Recuperando tus rutinas…')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B', 'Rutina A']);

  await act(async () => resumeServer());
  await waitFor(() => expect(screen.queryByText('Recuperando tus rutinas…')).not.toBeOnTheScreen());
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B', 'Rutina A']);
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();
  await screen.unmount();

  pauseServer();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  expect(screen.queryByText('Recuperando tus rutinas…')).not.toBeOnTheScreen();
});

it('keeps showing the progress while a recovery is running', async () => {
  serverRoutines.push(backedUpRoutine);
  const recoverRequests = silenceServer();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Recuperando tus rutinas…');
  await act(async () => jest.advanceTimersByTimeAsync(5_000));

  // Coming back asks for a recovery again, while the first one is still running.
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Volver' }));
  await act(async () => jest.advanceTimersByTimeAsync(5_000));
  await fireEvent.press(await screen.findByRole('button', { name: 'Reintentar' }));
  await act(async () => jest.advanceTimersByTimeAsync(7_000));

  expect(screen.getByText('Recuperando tus rutinas…')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();
  expect(countDownloads()).toBe(2);

  await act(async () => jest.advanceTimersByTimeAsync(3_000));
  recoverRequests();
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(20_000));
  expect(screen.queryByText('No se pudieron recuperar tus rutinas.')).not.toBeOnTheScreen();
});

it('keeps the sync notice when every routine is unavailable and the recovery fails', async () => {
  loseConnection();
  await renderRouter('./app', { initialUrl: '/' });
  await createRoutine('Rutina A');
  await changeAvailability('Rutina A', false);

  expect(await screen.findByText('No disponibles (1)')).toBeOnTheScreen();
  expect(await screen.findByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
  expect(screen.getByText(PENDING_NOTICE)).toBeOnTheScreen();
});

it('keeps the sync notice when the recovery and the next page fail', async () => {
  await openAppWithRoutines(45);
  await screen.unmount();
  runOnDatabase('DELETE FROM recoveries');
  await goOffline();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('No se pudieron recuperar tus rutinas.');

  runOnDatabase('ALTER TABLE routines RENAME TO unreachable_routines');
  await scrollTo(1_100);

  expect(screen.getByText('Rutina 26')).toBeOnTheScreen();
  expect(screen.getByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudieron cargar más rutinas.')).not.toBeOnTheScreen();
  expect(screen.getByText(OFFLINE_NOTICE)).toBeOnTheScreen();
});

it('renews an expired session and backs up pending routines', async () => {
  startWithPreviousVersion();
  startWithExpiredSession();

  await renderRouter('./app', { initialUrl: '/' });

  await waitFor(() =>
    expect(serverRoutines.map((routine) => routine.name).sort()).toEqual(['Rutina A', 'Rutina B']),
  );
  expect(screen.getByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
});

it('asks to sign in again when the session is rejected, and keeps the routines on the device', async () => {
  startWithPreviousVersion();
  startWithRejectedSession();

  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByRole('button', { name: 'Entrar' })).toBeOnTheScreen();
  await signIn();

  await screen.findByText('Rutina A');
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B', 'Rutina A']);
  await waitFor(() => expect(serverRoutines).toHaveLength(2));
});

it('recovers routines missing from a restored device after signing in', async () => {
  serverRoutines.push(backedUpRoutine);
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  await screen.unmount();

  // Android restores the database, but the session cannot be read on another phone.
  damageStoredValues();
  serverRoutines.push({ ...backedUpRoutine, id: '2', name: 'Rutina B' });
  await renderRouter('./app', { initialUrl: '/' });
  await signIn();

  expect(await screen.findByText('Rutina B')).toBeOnTheScreen();
  expect(screen.getByText('Rutina A')).toBeOnTheScreen();
});

it('keeps me signed in when renewing the session fails temporarily', async () => {
  startWithPreviousVersion();
  startWithExpiredSession();
  limitRequests();
  await renderRouter('./app', { initialUrl: '/' });
  await act(async () => jest.advanceTimersByTimeAsync(120_000));

  expect(screen.getByText('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeOnTheScreen();
  await screen.unmount();

  startSupabaseServer();
  await renderRouter('./app', { initialUrl: '/' });
  await waitFor(() => expect(serverRoutines).toHaveLength(2));
});

it.each([
  { situation: 'is pending', interruptRecovery: pauseServer },
  { situation: 'has failed', interruptRecovery: loseConnection },
])('creates a routine while the recovery $situation', async ({ interruptRecovery }) => {
  interruptRecovery();
  await renderRouter('./app', { initialUrl: '/' });

  await createRoutine('Rutina A');

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('backs up offline routines once when the connection returns', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  const recoverConnection = await goOffline();
  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');
  const uploadsWhileOffline = listUploads().length;

  await recoverConnection();
  await act(async () => jest.advanceTimersByTimeAsync(60_000));

  expect(serverRoutines.map((routine) => routine.name).sort()).toEqual(['Rutina A', 'Rutina B']);
  expect(listUploads().length - uploadsWhileOffline).toBe(1);
});

it('backs up pending routines when returning to the app', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  const recoverRequests = loseConnection();
  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');
  recoverRequests();

  await act(async () => leaveAndReturnToApp());

  await waitFor(() =>
    expect(serverRoutines).toEqual([expect.objectContaining({ name: 'Rutina A' })]),
  );
});

it('backs up a routine created while another backup is running', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  const resumeServer = pauseServer();
  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');

  await act(async () => resumeServer());

  await waitFor(() =>
    expect(serverRoutines.map((routine) => routine.name)).toEqual(['Rutina A', 'Rutina B']),
  );
  expect(listUploads()).toEqual([['Rutina A'], ['Rutina B']]);
});

it('backs up when the connection returns right after a failed session renewal', async () => {
  // The recovery is already completed, so its time limit cannot be what replaces the client.
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  await screen.unmount();
  runOnDatabase(`
    INSERT INTO routines (id, name, created_at, updated_at) VALUES
      ('1', 'Rutina A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
      ('2', 'Rutina B', '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
    INSERT INTO outbox (row_id) VALUES ('1'), ('2');
  `);
  startWithExpiredSession();
  const recoverConnection = await goOffline();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  // The library retries the renewal for less than 30 seconds, then repeats its failure for 60.
  await act(async () => jest.advanceTimersByTimeAsync(30_000));

  await recoverConnection();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(serverRoutines.map((routine) => routine.name).sort()).toEqual(['Rutina A', 'Rutina B']);
});

it('shows that there is no connection until it returns', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  expect(screen.queryByText(OFFLINE_NOTICE)).not.toBeOnTheScreen();

  const recoverConnection = await goOffline();
  expect(screen.getByText(OFFLINE_NOTICE)).toBeOnTheScreen();

  await act(async () => connectWithoutInternet());
  expect(screen.getByText(OFFLINE_NOTICE)).toBeOnTheScreen();

  await recoverConnection();
  expect(screen.queryByText(OFFLINE_NOTICE)).not.toBeOnTheScreen();
});

it('shows pending changes after a failed backup until they are backed up', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  const recoverRequests = loseConnection();

  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');
  expect(await screen.findByText(PENDING_NOTICE)).toBeOnTheScreen();

  recoverRequests();
  const resumeServer = pauseServer();
  await act(async () => leaveAndReturnToApp());
  expect(screen.getByText(PENDING_NOTICE)).toBeOnTheScreen();

  await act(async () => resumeServer());
  await waitFor(() => expect(serverRoutines).toHaveLength(1));
  await waitFor(() => expect(screen.queryByText(PENDING_NOTICE)).not.toBeOnTheScreen());
});

it('shows no notice while a normal backup is running', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  const resumeServer = pauseServer();

  await createRoutine('Rutina A');
  await screen.findByText('Rutina A');
  await waitFor(() => expect(listUploads()).toEqual([['Rutina A']]));

  expect(serverRoutines).toEqual([]);
  expect(screen.queryByText(PENDING_NOTICE)).not.toBeOnTheScreen();
  expect(screen.queryByText(OFFLINE_NOTICE)).not.toBeOnTheScreen();
  await act(async () => resumeServer());
});

it('shows the recovery error within 10 seconds offline with an expired session', async () => {
  startWithExpiredSession();
  await goOffline();
  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByText('Recuperando tus rutinas…')).toBeOnTheScreen();
  expect(screen.getByText(OFFLINE_NOTICE)).toBeOnTheScreen();

  await act(async () => jest.advanceTimersByTimeAsync(10_000));

  expect(screen.getByText('No se pudieron recuperar tus rutinas.')).toBeOnTheScreen();
  expect(screen.queryByText('Recuperando tus rutinas…')).not.toBeOnTheScreen();
  expect(screen.queryByText(OFFLINE_NOTICE)).not.toBeOnTheScreen();
});

it.each([
  { failure: 'is refused', interruptRequests: loseConnection },
  { failure: 'gets no answer', interruptRequests: silenceServer },
])(
  'recovers on retry right after a failed session renewal that $failure',
  async ({ interruptRequests }) => {
    startWithExpiredSession();
    serverRoutines.push(backedUpRoutine);
    const recoverRequests = interruptRequests();
    await renderRouter('./app', { initialUrl: '/' });
    await screen.findByText('Recuperando tus rutinas…');
    await act(async () => jest.advanceTimersByTimeAsync(10_000));

    recoverRequests();
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    await act(async () => jest.advanceTimersByTimeAsync(1_000));

    expect(screen.getByText('Rutina A')).toBeOnTheScreen();
  },
);

it('shows the new name after editing a routine, also after reopening the app', async () => {
  await openAppWithNewRoutine('Rutina A');
  await goOffline();

  await renameRoutine('Rutina A', 'Rutina de pierna');

  expect(await screen.findByText('Rutina de pierna')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();

  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  expect(await screen.findByText('Rutina de pierna')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();
});

it('does not save a blank name when editing', async () => {
  await openAppWithNewRoutine('Rutina A');
  await openEditor('Rutina A');

  await fireEvent.changeText(screen.getByLabelText('Nombre'), '   ');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));

  expect(await screen.findByText('Escribe un nombre para la rutina.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Tus rutinas' });
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('keeps the changes and shows an error when saving an edit fails', async () => {
  await openAppWithNewRoutine('Rutina A');
  await openEditor('Rutina A');
  runOnDatabase(`
    CREATE TRIGGER reject_changes BEFORE UPDATE ON routines
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await fireEvent.changeText(screen.getByLabelText('Nombre'), 'Rutina de pierna');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));

  expect(
    await screen.findByText('No se pudo guardar la rutina. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(screen.getByDisplayValue('Rutina de pierna')).toBeOnTheScreen();
});

it('shows an error and a retry when the routine cannot be loaded', async () => {
  await openAppWithNewRoutine('Rutina A');

  runOnDatabase('ALTER TABLE routines RENAME TO unreachable_routines');
  await fireEvent.press(screen.getByRole('button', { name: 'Editar Rutina A' }));
  expect(await screen.findByText('No se pudo cargar la rutina.')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Nombre')).not.toBeOnTheScreen();

  runOnDatabase('ALTER TABLE unreachable_routines RENAME TO routines');
  await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

  expect(await screen.findByDisplayValue('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByText('No se pudo cargar la rutina.')).not.toBeOnTheScreen();
});

it('backs up an offline edit when the connection returns', async () => {
  await openAppWithNewRoutine('Rutina A');
  const recoverConnection = await goOffline();
  await renameRoutine('Rutina A', 'Rutina de pierna');
  await screen.findByText('Rutina de pierna');

  await recoverConnection();

  await waitFor(() =>
    expect(serverRoutines).toEqual([expect.objectContaining({ name: 'Rutina de pierna' })]),
  );
});

it('backs up an edit made while the same routine is uploading', async () => {
  await openAppWithNewRoutine('Rutina A');
  const resumeServer = pauseServer();
  await renameRoutine('Rutina A', 'Rutina B');
  await screen.findByText('Rutina B');
  await waitFor(() => expect(listUploads()).toEqual([['Rutina A'], ['Rutina B']]));

  await renameRoutine('Rutina B', 'Rutina C');
  await screen.findByText('Rutina C');
  await act(async () => resumeServer());

  await waitFor(() =>
    expect(serverRoutines).toEqual([expect.objectContaining({ name: 'Rutina C' })]),
  );
});

it('keeps pending routines when updating from the previous version', async () => {
  runOnDatabase(`
    CREATE TABLE routines (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      is_backed_up INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE recoveries (completed_at TEXT NOT NULL);
    INSERT INTO recoveries (completed_at) VALUES ('2026-01-01T00:00:00.000Z');
    INSERT INTO routines (id, name, created_at, updated_at, is_backed_up) VALUES
      ('1', 'Rutina A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', 1),
      ('2', 'Rutina B', '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z', 0);
    PRAGMA user_version = 3;
  `);

  await renderRouter('./app', { initialUrl: '/' });

  await screen.findByText('Rutina B');
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B', 'Rutina A']);
  await waitFor(() =>
    expect(serverRoutines).toEqual([expect.objectContaining({ name: 'Rutina B' })]),
  );
});

it('does not record a change when nothing was edited', async () => {
  await openAppWithNewRoutine('Rutina A');
  const recoverConnection = await goOffline();
  const uploadsBefore = listUploads().length;

  await openEditor('Rutina A');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  await recoverConnection();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(listUploads()).toHaveLength(uploadsBefore);
});

it('moves a routine to the unavailable ones and back', async () => {
  await openAppWithNewRoutine('Rutina A');
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');
  expect(screen.queryByText(/^No disponibles/)).not.toBeOnTheScreen();

  await changeAvailability('Rutina A', false);
  expect(await screen.findByText('No disponibles (1)')).toBeOnTheScreen();
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B']);

  await fireEvent.press(screen.getByRole('button', { name: 'No disponibles (1)' }));
  expect(await screen.findByRole('header', { name: 'No disponibles' })).toBeOnTheScreen();
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina B')).not.toBeOnTheScreen();

  await changeAvailability('Rutina A', true);
  expect(await screen.findByText('Todas tus rutinas están disponibles.')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByText('Rutina A');
  expect(routineNamesFromTopToBottom().sort()).toEqual(['Rutina A', 'Rutina B']);
  expect(screen.queryByText(/^No disponibles/)).not.toBeOnTheScreen();
});

it('shows a message when every routine is unavailable', async () => {
  await openAppWithNewRoutine('Rutina A');

  await changeAvailability('Rutina A', false);

  expect(await screen.findByText('No tienes rutinas disponibles.')).toBeOnTheScreen();
  expect(screen.queryByText('Aún no tienes rutinas.')).not.toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'No disponibles (1)' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear rutina' })).toBeOnTheScreen();
});

it('recovers which routines are unavailable on another device', async () => {
  await openAppWithNewRoutine('Rutina A');
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');
  await changeAvailability('Rutina A', false);
  await screen.findByText('No disponibles (1)');
  await waitFor(() => expect(listUploads()).toEqual([['Rutina A'], ['Rutina B'], ['Rutina A']]));
  await screen.unmount();

  await signInOnAnotherDevice();

  await screen.findByText('Rutina B');
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B']);
  await fireEvent.press(screen.getByRole('button', { name: 'No disponibles (1)' }));
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('removes a routine after confirming, also after reopening the app', async () => {
  await openAppWithNewRoutine('Rutina A');
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');
  await goOffline();

  await askToDelete('Rutina A');
  expect(screen.getByText('No podrás recuperarla.')).toBeOnTheScreen();
  await confirmDeletion();

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  await waitFor(() => expect(routineNamesFromTopToBottom()).toEqual(['Rutina B']));

  await screen.unmount();
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina B');
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B']);
});

it('keeps the routine when the deletion is cancelled', async () => {
  await openAppWithNewRoutine('Rutina A');

  await askToDelete('Rutina A');
  await fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }));

  expect(screen.queryByText('¿Eliminar Rutina A?')).not.toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Editar rutina' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Tus rutinas' });
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('keeps the routine and shows an error when deleting fails', async () => {
  await openAppWithNewRoutine('Rutina A');
  await askToDelete('Rutina A');
  runOnDatabase(`
    CREATE TRIGGER reject_changes BEFORE UPDATE ON routines
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await confirmDeletion();

  expect(
    await screen.findByText('No se pudo eliminar la rutina. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Tus rutinas' });
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
});

it('backs up an offline deletion when the connection returns', async () => {
  await openAppWithNewRoutine('Rutina A');
  const recoverConnection = await goOffline();
  await askToDelete('Rutina A');
  await confirmDeletion();
  await screen.findByText('Aún no tienes rutinas.');

  await recoverConnection();

  await waitFor(() =>
    expect(serverRoutines).toEqual([
      expect.objectContaining({ name: 'Rutina A', deleted_at: expect.any(String) }),
    ]),
  );
});

it('does not recover deleted routines on another device', async () => {
  await openAppWithNewRoutine('Rutina A');
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');
  await askToDelete('Rutina A');
  await confirmDeletion();
  await waitFor(() =>
    expect(serverRoutines).toContainEqual(
      expect.objectContaining({ name: 'Rutina A', deleted_at: expect.any(String) }),
    ),
  );
  await screen.unmount();

  await signInOnAnotherDevice();

  await screen.findByText('Rutina B');
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina B']);
});

it('dates an edit after the version it replaces when the clock of the phone moved back', async () => {
  await openAppWithNewRoutine('Rutina A');
  const [{ updated_at: replacedDate }] = serverRoutines;
  jest.setSystemTime(Date.parse(replacedDate) - 3_600_000);

  await renameRoutine('Rutina A', 'Rutina de pierna');
  await screen.findByText('Rutina de pierna');

  await waitFor(() =>
    expect(serverRoutines).toEqual([expect.objectContaining({ name: 'Rutina de pierna' })]),
  );
  expect(Date.parse(serverRoutines[0].updated_at)).toBeGreaterThan(Date.parse(replacedDate));
});

it('removes a routine deleted elsewhere when a restored device signs in', async () => {
  serverRoutines.push(backedUpRoutine);
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  await screen.unmount();

  damageStoredValues();
  serverRoutines[0] = { ...backedUpRoutine, deleted_at: '2026-01-02T00:00:00.000Z' };
  await renderRouter('./app', { initialUrl: '/' });
  await signIn();

  expect(await screen.findByText('Aún no tienes rutinas.')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();
});

it('shows the newest version of a routine when a restored device signs in', async () => {
  serverRoutines.push(backedUpRoutine);
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  await screen.unmount();

  damageStoredValues();
  serverRoutines[0] = {
    ...backedUpRoutine,
    name: 'Rutina de pierna',
    updated_at: '2026-01-02T00:00:00.000Z',
  };
  await renderRouter('./app', { initialUrl: '/' });
  await signIn();

  expect(await screen.findByText('Rutina de pierna')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();
});

it('does not keep a change that could not be added to the outbox', async () => {
  await openAppWithNewRoutine('Rutina A');
  runOnDatabase(`
    CREATE TRIGGER reject_entries BEFORE INSERT ON outbox
    BEGIN SELECT RAISE(ABORT, 'disk full'); END;
  `);

  await renameRoutine('Rutina A', 'Rutina de pierna');

  expect(
    await screen.findByText('No se pudo guardar la rutina. Inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  await screen.findByRole('header', { name: 'Tus rutinas' });
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByText('Rutina de pierna')).not.toBeOnTheScreen();
});

it('keeps offline changes when signing in again', async () => {
  await openAppWithNewRoutine('Rutina A');
  await createRoutine('Rutina B');
  await screen.findByText('Rutina B');
  await waitFor(() => expect(serverRoutines).toHaveLength(2));
  const recoverConnection = await goOffline();
  await askToDelete('Rutina A');
  await confirmDeletion();
  await waitFor(() => expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen());
  await renameRoutine('Rutina B', 'Rutina de pierna');
  await screen.findByText('Rutina de pierna');
  await screen.unmount();

  // Edited later on another device: the deletion still wins.
  serverRoutines[0].updated_at = new Date(Date.now() + 3_600_000).toISOString();
  await recoverConnection();
  // The download ends first, so it still has the versions from before the changes.
  const resumeUploads = pauseUploads();
  startWithRejectedSession();
  await renderRouter('./app', { initialUrl: '/' });
  await signIn();
  await screen.findByRole('header', { name: 'Tus rutinas' });
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  // The second one was refused with the rejected session.
  expect(countDownloads()).toBe(3);
  expect(routineNamesFromTopToBottom()).toEqual(['Rutina de pierna']);

  await act(async () => resumeUploads());
  await waitFor(() =>
    expect(serverRoutines).toEqual([
      expect.objectContaining({ name: 'Rutina A', deleted_at: expect.any(String) }),
      expect.objectContaining({ name: 'Rutina de pierna', deleted_at: null }),
    ]),
  );
});

/** Turns on airplane mode, until the returned function is called. */
async function goOffline() {
  const recoverRequests = loseConnection();
  await act(async () => disconnectNetwork());

  return async () => {
    recoverRequests();
    await act(async () => reconnectNetwork());
  };
}

/** Leaves the device as the version without backups did, with two routines. */
function startWithPreviousVersion() {
  runOnDatabase(`
    CREATE TABLE routines (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    INSERT INTO routines (id, name, created_at, updated_at) VALUES
      ('1', 'Rutina A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
      ('2', 'Rutina B', '2026-01-02T00:00:00.000Z', '2026-01-02T00:00:00.000Z');
    PRAGMA user_version = 1;
  `);
}

async function signInOnAnotherDevice() {
  startWithEmptyDatabase();
  startSignedOut();
  await renderRouter('./app', { initialUrl: '/' });
  await signIn();
}

async function signIn() {
  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
}

async function createRoutine(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
}

/** The routine is already backed up, so later requests come only from what each test does. */
async function openAppWithNewRoutine(name: string) {
  await renderRouter('./app', { initialUrl: '/' });
  await createRoutine(name);
  await screen.findByText(name);
  await waitFor(() => expect(serverRoutines).toHaveLength(1));
}

async function openEditor(name: string) {
  await fireEvent.press(await screen.findByRole('button', { name: `Editar ${name}` }));
  await screen.findByRole('header', { name: 'Editar rutina' });
  await screen.findByDisplayValue(name);
}

async function renameRoutine(name: string, newName: string) {
  await openEditor(name);
  await fireEvent.changeText(screen.getByLabelText('Nombre'), newName);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
}

async function changeAvailability(name: string, isAvailable: boolean) {
  await openEditor(name);
  const availability = screen.getByRole('switch', { name: 'Disponible para entrenar' });
  expect(availability).toHaveProp('value', !isAvailable);
  await fireEvent(availability, 'valueChange', isAvailable);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
}

async function askToDelete(name: string) {
  await openEditor(name);
  await fireEvent.press(screen.getByRole('button', { name: 'Eliminar rutina' }));
  await screen.findByRole('header', { name: `¿Eliminar ${name}?` });
}

/** The panel repeats the label of the button that opened it, and is the last one on the screen. */
async function confirmDeletion() {
  await fireEvent.press(screen.getAllByRole('button', { name: 'Eliminar rutina' }).at(-1)!);
}

// The list does not really move in Jest, so its scroll orders are what can be checked.
function watchListScroll() {
  const listScroll = jest.mocked(ScrollView.prototype.scrollTo);
  listScroll.mockClear();
  return listScroll;
}

async function openAppWithRoutines(count: number, creationDate = oneDayPerRoutine) {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Aún no tienes rutinas.');
  await screen.unmount();

  for (let position = 1; position <= count; position++) {
    const createdAt = creationDate(position);
    runOnDatabase(`
      INSERT INTO routines (id, name, created_at, updated_at)
      VALUES ('${position}', '${routineName(position)}', '${createdAt}', '${createdAt}');
      INSERT INTO outbox (row_id) VALUES ('${position}');
    `);
  }

  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText(routineName(count));
}

function oneDayPerRoutine(position: number) {
  return new Date(Date.UTC(2026, 0, position)).toISOString();
}

function routineNamesFromNewest(count: number) {
  return Array.from({ length: count }, (_, index) => routineName(count - index));
}

function routineName(position: number) {
  return `Rutina ${String(position).padStart(2, '0')}`;
}

async function scrollTo(offset: number) {
  await fireEvent.scroll(screen.getByTestId('routine-list'), {
    nativeEvent: { contentOffset: { x: 0, y: offset } },
  });
  await act(async () => jest.advanceTimersByTimeAsync(100));
}

async function routineNamesInWholeList() {
  const nameByPosition = new Map<number, string>();
  for (let offset = 0; offset <= 5_000; offset += 500) {
    await scrollTo(offset);
    for (const routine of screen.getAllByText(/^Rutina/)) {
      nameByPosition.set(distanceFromTop(routine), routine.props.children);
    }
  }
  return [...nameByPosition].sort(([first], [second]) => first - second).map(([, name]) => name);
}

// FlashList reuses rows, so their order in the tree is not the order on the screen.
function routineNamesFromTopToBottom() {
  return screen
    .getAllByText(/^Rutina/)
    .map((routine) => ({ name: routine.props.children, top: distanceFromTop(routine) }))
    .sort((first, second) => first.top - second.top)
    .map(({ name }) => name);
}

function distanceFromTop(routine: ReturnType<typeof screen.getByText>) {
  let element: typeof routine | null = routine;
  while (element) {
    const { position, top } = StyleSheet.flatten(element.props.style) ?? {};
    if (position === 'absolute') return Number(top);
    element = element.parent;
  }
  throw new Error('The routine is not inside a list row.');
}
