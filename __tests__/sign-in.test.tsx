import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { colors } from '@/shared/ui';

import {
  account,
  breakServer,
  countSignInRequests,
  loseConnection,
  pauseServer,
  silenceServer,
  startSupabaseServer,
} from '../test-support/supabase-server';
import { runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { damageStoredValues, startSignedIn, startSignedOut } from '../test-support/secure-store';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedOut();
  startSupabaseServer();
});

it('shows the sign-in screen when not signed in', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByRole('header', { name: 'PrimeFlow Gym' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Correo')).toBeOnTheScreen();
  expect(screen.getByLabelText('Contraseña')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Entrar' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Tus rutinas' })).not.toBeOnTheScreen();
});

it('shows the logo on the sign-in screen', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  // Screen readers skip it, because the title next to it already names the app.
  const logo = await screen.findByTestId('logo', { includeHiddenElements: true });
  expect(logo).toHaveProp(
    'source',
    expect.objectContaining({ testUri: expect.stringMatching(/assets\/logo\.png$/) }),
  );
});

it('shows routines created before signing in after entering the right credentials', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByRole('header', { name: 'PrimeFlow Gym' });
  runOnDatabase(`
    INSERT INTO routines (id, name, created_at, updated_at)
    VALUES ('1', 'Rutina A', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')
  `);

  await signIn(account);

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeOnTheScreen();
});

it('leads to sign-in when a link is opened without signing in', async () => {
  await renderRouter('./app', { initialUrl: '/routines/new' });

  expect(await screen.findByRole('button', { name: 'Entrar' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Nueva rutina' })).not.toBeOnTheScreen();

  await signIn(account);

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Nueva rutina' })).not.toBeOnTheScreen();
});

it('shows which field is empty or invalid and does not contact the server', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  await signIn({ email: '', password: '' });
  expect(await screen.findByText('Escribe tu correo.')).toBeOnTheScreen();
  expect(screen.getByText('Escribe tu contraseña.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Correo')).toHaveStyle({ borderColor: colors.error });
  expect(screen.getByLabelText('Contraseña')).toHaveStyle({ borderColor: colors.error });

  await signIn({ email: 'persona@', password: 'correct-password' });
  expect(await screen.findByText('Escribe un correo válido.')).toBeOnTheScreen();
  expect(screen.queryByText('Escribe tu contraseña.')).not.toBeOnTheScreen();
  expect(screen.getByDisplayValue('persona@')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('correct-password')).toBeOnTheScreen();

  expect(fetch).not.toHaveBeenCalled();
});

it('removes spaces around the email when signing in', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  await signIn({ email: ' persona@example.com ', password: 'correct-password' });

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
});

it('keeps what was typed and shows that the credentials are wrong', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  await signIn({ email: 'persona@example.com', password: 'wrong-password' });

  expect(await screen.findByText('El correo o la contraseña no son correctos.')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('persona@example.com')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('wrong-password')).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Tus rutinas' })).not.toBeOnTheScreen();
});

it('keeps what was typed and shows that there is no connection', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  loseConnection();

  await signIn(account);

  expect(
    await screen.findByText('No hay conexión. Revisa tu internet e inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(screen.getByDisplayValue('persona@example.com')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('correct-password')).toBeOnTheScreen();
});

it('keeps what was typed and shows a general error when the server fails', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  breakServer();

  await signIn(account);

  expect(await screen.findByText('No se pudo entrar. Inténtalo de nuevo.')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('persona@example.com')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('correct-password')).toBeOnTheScreen();
});

it('shows that it is signing in and sends the request only once', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  const resumeServer = pauseServer();

  await signIn(account);

  const signInButton = screen.getByRole('button', { name: 'Entrando…' });
  expect(signInButton).toBeBusy();
  await fireEvent.press(signInButton);
  await act(async () => resumeServer());

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(countSignInRequests()).toBe(1);
});

it('goes straight to routines after reopening the app offline with an expired session', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await signIn(account);
  await screen.findByText('Aún no tienes rutinas.');
  await screen.unmount();

  const threeDays = 3 * 24 * 60 * 60 * 1_000;
  jest.setSystemTime(Date.now() + threeDays);
  loseConnection();
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Aún no tienes rutinas.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeOnTheScreen();
});

it('shows and hides the password', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  await fireEvent.changeText(await screen.findByLabelText('Contraseña'), 'correct-password');
  expect(screen.getByLabelText('Contraseña')).toHaveProp('secureTextEntry', true);

  await fireEvent.press(screen.getByRole('button', { name: 'Ver contraseña' }));
  expect(screen.getByLabelText('Contraseña')).toHaveProp('secureTextEntry', false);
  expect(screen.getByDisplayValue('correct-password')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Ocultar contraseña' }));
  expect(screen.getByLabelText('Contraseña')).toHaveProp('secureTextEntry', true);
});

it('signs in from the keyboard only once', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  const resumeServer = pauseServer();
  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);

  await fireEvent(screen.getByLabelText('Contraseña'), 'submitEditing');
  await fireEvent(screen.getByLabelText('Contraseña'), 'submitEditing');
  await act(async () => resumeServer());

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(countSignInRequests()).toBe(1);
});

it('lets me sign in again when the saved session cannot be read', async () => {
  startSignedIn();
  damageStoredValues();
  await renderRouter('./app', { initialUrl: '/' });

  await signIn(account);

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
});

it('leads to sign-in when an unknown link is opened without signing in', async () => {
  await renderRouter('./app', { initialUrl: '/unknown' });

  expect(await screen.findByRole('button', { name: 'Entrar' })).toBeOnTheScreen();
});

it('shows my routines when an unknown link is opened after signing in', async () => {
  startSignedIn();

  await renderRouter('./app', { initialUrl: '/unknown' });

  expect(await screen.findByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
});

it('shows that there is no connection when the server takes too long', async () => {
  await renderRouter('./app', { initialUrl: '/' });
  silenceServer();

  await signIn(account);
  await act(async () => jest.advanceTimersByTimeAsync(14_000));
  expect(screen.getByRole('button', { name: 'Entrando…' })).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(1_000));

  expect(
    await screen.findByText('No hay conexión. Revisa tu internet e inténtalo de nuevo.'),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Entrar' })).toBeOnTheScreen();
  expect(screen.getByDisplayValue('persona@example.com')).toBeOnTheScreen();
});

async function signIn({ email, password }: typeof account) {
  await fireEvent.changeText(await screen.findByLabelText('Correo'), email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
}
