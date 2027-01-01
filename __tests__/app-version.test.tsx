import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Linking, StyleSheet } from 'react-native';

import { startInForeground } from '../test-support/app-state';
import { disconnectNetwork, startWithNetwork } from '../test-support/network';
import { runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import { loseConnection, pauseServer, startSupabaseServer } from '../test-support/supabase-server';

// In the real app, it is the content of app.json that the build saves in the APK.
jest.mock('expo-constants', () => {
  const actual = jest.requireActual<typeof import('expo-constants')>('expo-constants');
  const expoConfig = { value: { version: '1.0.0' } };
  const constants = Object.create(actual.default, { expoConfig });
  return { ...actual, __esModule: true, default: constants };
});

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
  jest.mocked(Linking.openURL).mockReset().mockResolvedValue(undefined);
});

it('shows the version of the app', async () => {
  const resumeServer = pauseServer();
  await openApp();
  await screen.findByText('Recuperando tus rutinas…');
  expect(versionLink()).toBeOnTheScreen();

  await act(async () => resumeServer());
  await screen.findByText('Aún no tienes rutinas.');
  expect(versionLink()).toBeOnTheScreen();

  await createRoutine('Rutina A');
  await act(async () => disconnectNetwork());
  expect(await screen.findByText(/^Sin conexión/)).toBeOnTheScreen();
  expect(textsFromTopToBottom(/^(Rutina|Versión)/)).toEqual(['Rutina A', 'Versión 1.0.0']);

  runOnDatabase('ALTER TABLE routines RENAME TO unreachable_routines');
  await press('Crear rutina');
  await press('Volver');
  await screen.findByText('No se pudieron cargar tus rutinas.');
  expect(versionLink()).toBeOnTheScreen();
});

it('shows the version of the app when the first download fails', async () => {
  loseConnection();
  await openApp();

  await screen.findByText('No se pudieron recuperar tus rutinas.');
  expect(versionLink()).toBeOnTheScreen();
});

it('opens the changes of the version', async () => {
  const errorMessage = 'No se pudieron abrir los cambios. Inténtalo de nuevo.';
  const changes = 'https://github.com/bryandms/prime-flow-gym/blob/main/CHANGELOG.md#100';
  await openApp();
  await screen.findByText('Aún no tienes rutinas.');
  expect(StyleSheet.flatten(versionLink().props.style).minHeight).toBeGreaterThanOrEqual(48);

  // Like Android without an app for links.
  jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error('Could not open URL'));
  await act(() => fireEvent.press(versionLink()));
  expect(screen.getByText(errorMessage)).toBeOnTheScreen();

  await act(() => fireEvent.press(versionLink()));
  expect(screen.queryByText(errorMessage)).not.toBeOnTheScreen();
  expect(jest.mocked(Linking.openURL).mock.calls).toEqual([[changes], [changes]]);
});

async function openApp() {
  await renderRouter('./app', { initialUrl: '/' });
}

async function createRoutine(name: string) {
  await press('Crear rutina');
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), name);
  await press('Guardar rutina');
  await screen.findByText(name);
}

async function press(name: string) {
  const button = await screen.findByRole('button', { name });
  await act(() => fireEvent.press(button));
}

function versionLink() {
  return screen.getByRole('link', { name: 'Versión 1.0.0' });
}

function textsFromTopToBottom(content: RegExp) {
  return screen.getAllByText(content).map((text) => text.props.children);
}
