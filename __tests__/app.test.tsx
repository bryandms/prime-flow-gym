import { renderRouter, screen } from 'expo-router/testing-library';

it('shows the app name when the app opens', async () => {
  await renderRouter('./app', { initialUrl: '/' });

  expect(screen.getByText('PrimeFlow Gym')).toBeOnTheScreen();
});
