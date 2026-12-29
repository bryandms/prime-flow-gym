import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { startWithEmptyDatabase } from '../test-support/nodeSQLite';

beforeEach(startWithEmptyDatabase);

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

  await fireEvent.press(await screen.findByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(await screen.findByLabelText('Nombre'), 'Rutina A');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));

  expect(await screen.findByText('Rutina A')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Tus rutinas' })).toBeOnTheScreen();
  expect(screen.queryByText('Aún no tienes rutinas.')).not.toBeOnTheScreen();
});
