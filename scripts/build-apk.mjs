// Builds the signed release APK. The signing key stays outside the repo and the
// password reaches Gradle through environment variables, so it is never logged.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const apkPath = 'android/app/build/outputs/apk/release/app-release.apk';
const keyFolder = join(homedir(), '.config/prime-flow');
const signingFile = join(keyFolder, 'signing.properties');

function fail(message) {
  console.error(`\nError: ${message}`);
  process.exit(1);
}

if (!existsSync(signingFile)) fail(`${signingFile} does not exist.`);

const signing = Object.fromEntries(
  readFileSync(signingFile, 'utf8')
    .split('\n')
    .filter((line) => line.includes('='))
    .map((line) => {
      const separator = line.indexOf('=');
      return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
    }),
);

// With an incomplete key, Gradle signs with the debug key and still succeeds.
const missingFields = ['storeFile', 'password', 'keyAlias'].filter((field) => !signing[field]);
if (missingFields.length > 0) fail(`${signingFile} is missing: ${missingFields.join(', ')}.`);

const gradlePropertyPrefix = 'ORG_GRADLE_PROJECT_android.injected.signing.';
const signingEnvironment = {
  [`${gradlePropertyPrefix}store.file`]: resolve(keyFolder, signing.storeFile),
  [`${gradlePropertyPrefix}store.password`]: signing.password,
  [`${gradlePropertyPrefix}key.alias`]: signing.keyAlias,
  [`${gradlePropertyPrefix}key.password`]: signing.password,
};

function run(command, commandArguments, options) {
  const { status } = spawnSync(command, commandArguments, { stdio: 'inherit', ...options });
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
  { cwd: 'android', env: { ...process.env, ...signingEnvironment } },
);

const buildToolsFolder = join(process.env.ANDROID_HOME, 'build-tools');
const versionOrder = new Intl.Collator('en', { numeric: true });
const latestVersion = readdirSync(buildToolsFolder).sort(versionOrder.compare).at(-1);
const { status, stdout } = spawnSync(
  join(buildToolsFolder, latestVersion, 'apksigner'),
  ['verify', '--print-certs', apkPath],
  { encoding: 'utf8' },
);
if (status !== 0) fail('could not verify the APK signature.');
if (stdout.includes('CN=Android Debug')) fail('the APK is signed with the debug key.');

console.log(`\nAPK: ${apkPath}`);
