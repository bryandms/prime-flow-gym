// Builds the signed release APK. The signing key stays outside the repo and the
// password reaches Gradle through environment variables, so it is never logged.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const keyDir = join(homedir(), '.config/prime-flow');
const signing = Object.fromEntries(
  readFileSync(join(keyDir, 'signing.properties'), 'utf8')
    .split('\n')
    .filter((line) => line.includes('='))
    .map((line) => {
      const separator = line.indexOf('=');
      return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
    }),
);

const prefix = 'ORG_GRADLE_PROJECT_android.injected.signing.';
const signingEnv = {
  [`${prefix}store.file`]: resolve(keyDir, signing.storeFile),
  [`${prefix}store.password`]: signing.password,
  [`${prefix}key.alias`]: signing.keyAlias,
  [`${prefix}key.password`]: signing.password,
};

function run(command, args, options) {
  const { status } = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (status !== 0) process.exit(status ?? 1);
}

run('pnpm', ['expo', 'prebuild', '--clean', '--platform', 'android', '--no-install'], {
  env: { ...process.env, CI: '1' },
});
run(
  './gradlew',
  [
    ':app:assembleRelease',
    '-PreactNativeArchitectures=arm64-v8a',
    '--no-daemon',
    '--console=plain',
  ],
  { cwd: 'android', env: { ...process.env, ...signingEnv } },
);

console.log('\nAPK: android/app/build/outputs/apk/release/app-release.apk');
