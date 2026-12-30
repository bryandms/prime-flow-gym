import { renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { startInForeground } from '../test-support/app-state';
import { startWithNetwork } from '../test-support/network';
import { startWithEmptyDatabase } from '../test-support/node-sqlite';
import { startSignedIn } from '../test-support/secure-store';
import { serverRoutines, startSupabaseServer } from '../test-support/supabase-server';

const firstDate = '2026-01-01T00:00:00.000Z';
const laterDate = '2026-01-02T00:00:00.000Z';

const backedUpRoutine = {
  id: '1',
  name: 'Rutina A',
  is_available: true,
  created_at: firstDate,
  updated_at: firstDate,
  deleted_at: null,
};

beforeEach(() => {
  startWithEmptyDatabase();
  startSignedIn();
  startSupabaseServer();
  startWithNetwork();
  startInForeground();
});

it('shows changes made elsewhere when opening the app', async () => {
  await openAppWithTwoRoutines();
  await screen.unmount();

  changeRoutinesElsewhere();
  await renderRouter('./app', { initialUrl: '/' });

  await expectRoutinesChangedElsewhere();
});

/** The app already recovered its data, so what it shows later comes from the next downloads. */
async function openAppWithTwoRoutines() {
  serverRoutines.push(backedUpRoutine, { ...backedUpRoutine, id: '2', name: 'Rutina B' });
  await renderRouter('./app', { initialUrl: '/' });
  await screen.findByText('Rutina A');
  expect(screen.getByText('Rutina B')).toBeOnTheScreen();
}

/** Edits the first routine, deletes the second one and creates another. */
function changeRoutinesElsewhere() {
  Object.assign(serverRoutines[0], { name: 'Rutina de pierna', updated_at: laterDate });
  Object.assign(serverRoutines[1], { updated_at: laterDate, deleted_at: laterDate });
  serverRoutines.push({ ...backedUpRoutine, id: '3', name: 'Rutina C', created_at: laterDate });
}

async function expectRoutinesChangedElsewhere() {
  expect(await screen.findByText('Rutina de pierna')).toBeOnTheScreen();
  expect(await screen.findByText('Rutina C')).toBeOnTheScreen();
  await waitFor(() => expect(screen.queryByText('Rutina B')).not.toBeOnTheScreen());
  expect(screen.queryByText('Rutina A')).not.toBeOnTheScreen();
}
