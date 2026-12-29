import { renderRouter, screen } from 'expo-router/testing-library';

it('shows a message and a way to create a routine when there are none', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  expect(await screen.findByText('Aún no tienes rutinas.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Crear rutina' })).toBeOnTheScreen();
});
