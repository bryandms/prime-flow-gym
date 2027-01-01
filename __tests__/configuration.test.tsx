import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedOut } from '../test-support/secure-store';
import { account, startSupabaseServer } from '../test-support/supabase-server';

const URL_NAME = 'EXPO_PUBLIC_SUPABASE_URL';
const KEY_NAME = 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY';

const originalEnvironment = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnvironment };
});

it('uses the Supabase project of the environment', async () => {
  startWithEmptyDatabase();
  startSignedOut();
  startSupabaseServer();
  await renderRouter('./app', { initialUrl: '/' });

  await fireEvent.changeText(await screen.findByLabelText('Correo'), account.email);
  await fireEvent.changeText(screen.getByLabelText('Contraseña'), account.password);
  await act(() => fireEvent.press(screen.getByRole('button', { name: 'Entrar' })));
  await screen.findByRole('header', { name: 'Tus rutinas' });

  // The values of test-support/setup.ts.
  const [address, request] = jest.mocked(fetch).mock.calls[0];
  expect(String(address)).toMatch(/^https:\/\/project-of-the-tests\.supabase\.co\//);
  expect(new Headers(request?.headers).get('apikey')).toBe('sb_publishable_of_the_tests');
});

it.each([URL_NAME, KEY_NAME])('says which Supabase value is missing: %s', (missingName) => {
  delete process.env[missingName];

  expect(openSignInRoute).toThrow(`${missingName} is missing`);
});

it.each([URL_NAME, KEY_NAME])('says which Supabase value is empty: %s', (emptyName) => {
  process.env[emptyName] = '';

  expect(openSignInRoute).toThrow(`${emptyName} is missing`);
});

it.each([
  { missingName: URL_NAME, content: `${KEY_NAME}=any-key` },
  { missingName: KEY_NAME, content: `${URL_NAME}=https://any.supabase.co\n${KEY_NAME}=` },
])('does not build an APK without $missingName', ({ missingName, content }) => {
  const errorOutput = buildApkWith(content);

  expect(errorOutput).toContain(`missing in .env: ${missingName}.`);
});

function openSignInRoute() {
  jest.isolateModules(() => {
    jest.requireActual('../app/sign-in');
  });
}

/** Runs in an empty folder that is also the home folder, so it never finds a signing key. */
function buildApkWith(environmentFile: string) {
  const folder = mkdtempSync(join(tmpdir(), 'prime-flow-gym-'));
  try {
    writeFileSync(join(folder, '.env'), environmentFile);
    const { stderr } = spawnSync('node', [resolve('scripts/build-apk.mjs')], {
      cwd: folder,
      encoding: 'utf8',
      env: { NODE_ENV: 'test', PATH: process.env.PATH, HOME: folder },
    });
    return stderr;
  } finally {
    rmSync(folder, { recursive: true });
  }
}
