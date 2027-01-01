import { buildApkWith, startBrokenServer, startFunctionServer } from '../test-support/apk-build';

const PUSH = { push_changes_v12: ['changes', 'phone_time'] };
const PULL = { pull_changes_v10: ['previous_cursor'] };
const CHANGELOG = '# Changelog\n\n## 1.2.0\n\n2027-01-02\n\n## 1.1.0\n\n2027-01-01\n';

let server: Awaited<ReturnType<typeof startFunctionServer>> | undefined;

afterEach(async () => {
  await server?.stop();
  server = undefined;
});

it.each(['1.3.0', '1.2', '1.2.00', '11.2.0'])(
  'does not build an APK without its changelog: %s',
  async (version) => {
    server = await startFunctionServer({ ...PUSH, ...PULL });

    const { errorOutput } = await buildApkWith({ files: projectFiles({ version }) });

    expect(errorOutput).toContain(`CHANGELOG.md has no "## ${version}" section`);
  },
);

it.each([
  { missing: 'push_changes_v12(changes, phone_time)', functions: PULL },
  {
    missing: 'push_changes_v12(changes, phone_time)',
    functions: { ...PULL, push_changes_v12: ['changes'] },
  },
  { missing: 'pull_changes_v10(previous_cursor)', functions: PUSH },
  {
    missing: 'pull_changes_v10(previous_cursor), push_changes_v12(changes, phone_time)',
    functions: {},
  },
])(
  'does not build an APK when Supabase lacks a function: $missing',
  async ({ missing, functions }) => {
    server = await startFunctionServer(functions);

    const { errorOutput } = await buildApkWith({ files: projectFiles() });

    expect(errorOutput).toContain(`Supabase lacks: ${missing}.`);
    expect(errorOutput).toContain('supabase/migrations');
  },
);

it('does not build an APK when it cannot check Supabase', async () => {
  server = await startBrokenServer();
  const brokenBuild = await buildApkWith({ files: projectFiles() });
  expect(brokenBuild.errorOutput).toContain('unexpected reply from Supabase');
  expect(brokenBuild.errorOutput).toContain('503');

  await server.stop();
  const offlineBuild = await buildApkWith({ files: projectFiles() });
  server = undefined;
  expect(offlineBuild.errorOutput).toContain('could not connect to Supabase');
});

it('writes the version in the name of the APK', async () => {
  server = await startFunctionServer({ ...PUSH, ...PULL });
  const gradle =
    'mkdir -p app/build/outputs/apk/release && touch app/build/outputs/apk/release/app-release.apk';

  const { output, files } = await buildApkWith({
    files: {
      ...projectFiles(),
      '.config/prime-flow/signing.properties': 'storeFile=any.p12\npassword=any\nkeyAlias=any\n',
      'android-sdk/build-tools/37.0.0/apksigner': '#!/bin/sh\necho CN=Somebody\n',
      'bin/pnpm': '#!/bin/sh\nexit 0\n',
      'android/gradlew': `#!/bin/sh\n${gradle}\n`,
    },
    programs: ['android-sdk/build-tools/37.0.0/apksigner', 'bin/pnpm', 'android/gradlew'],
  });

  expect(files).toContain('prime-flow-gym-1.2.0.apk');
  expect(output).toMatch(/APK: \/.*\/prime-flow-gym-1\.2\.0\.apk\n$/);
});

function projectFiles({ version = '1.2.0' } = {}) {
  return {
    '.env': `EXPO_PUBLIC_SUPABASE_URL=${server?.url}\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=any-key\n`,
    'app.json': JSON.stringify({ expo: { version } }),
    'CHANGELOG.md': CHANGELOG,
  };
}
