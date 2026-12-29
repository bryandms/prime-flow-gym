import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { account, startAuthServer } from '../test-support/auth-server';
import { runOnDatabase, startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedOut } from '../test-support/secure-store';

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedOut();
  startAuthServer();
});

it('shows the sign-in screen when not signed in', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByRole('header', { name: 'PrimeFlow Gym' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Correo')).toBeOnTheScreen();
  expect(screen.getByLabelText('Contraseña')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Entrar' })).toBeOnTheScreen();
  expect(screen.queryByRole('header', { name: 'Tus rutinas' })).not.toBeOnTheScreen();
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

async function signIn({ email, password }: typeof account) {
  await fireEvent.changeText(await screen.findByLabelText('Correo'), email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
}
