import configureApp from '../app.config';

it('gives each version a higher Android number', () => {
  const versions = ['1.0.0', '1.0.1', '1.0.10', '1.2.10', '1.3.0', '1.10.0', '2.0.0', '11.0.0'];

  const numbers = versions.map(androidNumberOf);

  expect(numbers).toEqual([...new Set(numbers)].sort((first, second) => first - second));
  // The APKs from before the versions have the number 1, and Android accepts up to 2,100,000,000.
  expect(numbers[0]).toBeGreaterThan(1);
  expect(androidNumberOf('999.999.999')).toBeLessThanOrEqual(2_100_000_000);
});

it.each(['1.0', '1.0.0-beta', '1.1000.0', 'v1.0.0', '01.0.0', '1000.0.0', ''])(
  'rejects a version without an Android number: "%s"',
  (version) => {
    expect(() => androidNumberOf(version)).toThrow('app.json');
  },
);

function androidNumberOf(version: string) {
  const { android } = configureApp({ config: { name: 'PrimeFlow Gym', version } });
  return android.versionCode;
}
