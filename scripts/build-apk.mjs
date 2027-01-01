// Builds the signed release APK. The signing key stays outside the repo and the
// password reaches Gradle through environment variables, so it is never logged.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseEnv } from 'node:util';

import { checkSupabaseFunctions } from './supabase-functions.mjs';

const GRADLE_APK_PATH = 'android/app/build/outputs/apk/release/app-release.apk';
const KEY_FOLDER = join(homedir(), '.config/prime-flow');
const SIGNING_FILE = join(KEY_FOLDER, 'signing.properties');
const REQUIRED_SIGNING_FIELDS = ['storeFile', 'password', 'keyAlias'];
const URL_VARIABLE = 'EXPO_PUBLIC_SUPABASE_URL';
const KEY_VARIABLE = 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY';
// The ones Expo reads for a release build. The later ones win.
const ENVIRONMENT_FILES = ['.env', '.env.production', '.env.local', '.env.production.local'];

try {
  const apkPath = await buildSignedApk();
  console.log(`\nAPK: ${apkPath}`);
} catch (error) {
  console.error(`\nError: ${error.message}`);
  process.exitCode = 1;
}

async function buildSignedApk() {
  const supabaseProject = readSupabaseProject();
  const version = readVersion();
  rejectVersionWithoutChanges(version);
  await checkSupabaseFunctions(supabaseProject);
  const signing = readSigningProperties();
  const signatureVerifier = findSignatureVerifier();
  generateAndroidProject();
  compileApk(signing);
  rejectDebugSignature(signatureVerifier);
  return copyWithVersion(version);
}

// Without them the build succeeds, but the app closes when it opens.
function readSupabaseProject() {
  const files = ENVIRONMENT_FILES.filter((file) => existsSync(file));
  const variables = Object.assign(
    {},
    ...files.map((file) => parseEnv(readFileSync(file, 'utf8'))),
    process.env,
  );
  const missingVariables = [URL_VARIABLE, KEY_VARIABLE].filter((name) => !variables[name]);
  if (missingVariables.length > 0) {
    throw new Error(`missing in .env: ${missingVariables.join(', ')}. See .env.example.`);
  }
  return { url: variables[URL_VARIABLE], publishableKey: variables[KEY_VARIABLE] };
}

function readVersion() {
  return JSON.parse(readFileSync('app.json', 'utf8')).expo.version;
}

// The app opens this section, and its link only works when the heading has nothing else.
function rejectVersionWithoutChanges(version) {
  const lines = readFileSync('CHANGELOG.md', 'utf8').split(/\s*\n/);
  if (!lines.includes(`## ${version}`)) {
    throw new Error(`CHANGELOG.md has no "## ${version}" section, the version of app.json.`);
  }

  const otherVersion = lines
    .filter((line) => line.startsWith('## '))
    .map((heading) => heading.slice('## '.length))
    .find((other) => other !== version && withoutDots(other) === withoutDots(version));
  if (otherVersion) {
    throw new Error(
      `${version} and ${otherVersion} have the same link in CHANGELOG.md. Use another version.`,
    );
  }
}

// GitHub makes the link of a heading without its dots.
function withoutDots(version) {
  return version.replaceAll('.', '');
}

function readSigningProperties() {
  if (!existsSync(SIGNING_FILE)) throw new Error(`${SIGNING_FILE} does not exist.`);

  const signing = parseProperties(readFileSync(SIGNING_FILE, 'utf8'));

  // With an incomplete key, Gradle signs with the debug key and still succeeds.
  const missingFields = REQUIRED_SIGNING_FIELDS.filter((field) => !signing[field]);
  if (missingFields.length > 0) {
    throw new Error(`${SIGNING_FILE} is missing: ${missingFields.join(', ')}.`);
  }

  return signing;
}

function parseProperties(content) {
  const properties = content.matchAll(/^\s*(\w+)\s*=(.*)$/gm);
  return Object.fromEntries(Array.from(properties, ([, name, value]) => [name, value.trim()]));
}

function findSignatureVerifier() {
  const androidSdkFolder = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (!androidSdkFolder) throw new Error('set ANDROID_HOME to the Android SDK folder.');

  const buildToolsFolder = join(androidSdkFolder, 'build-tools');
  const versionOrder = new Intl.Collator('en', { numeric: true });
  const latestVersion = readdirSync(buildToolsFolder).sort(versionOrder.compare).at(-1);
  return join(buildToolsFolder, latestVersion, 'apksigner');
}

function generateAndroidProject() {
  run('pnpm expo prebuild --clean --platform android --no-install', {
    env: { ...process.env, CI: '1' },
  });
}

function compileApk(signing) {
  run(
    './gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon --console=plain',
    { cwd: 'android', env: { ...process.env, ...signingEnvironment(signing) } },
  );
}

function signingEnvironment({ storeFile, password, keyAlias }) {
  const gradlePropertyPrefix = 'ORG_GRADLE_PROJECT_android.injected.signing.';
  return {
    [`${gradlePropertyPrefix}store.file`]: resolve(KEY_FOLDER, storeFile),
    [`${gradlePropertyPrefix}store.password`]: password,
    [`${gradlePropertyPrefix}key.alias`]: keyAlias,
    [`${gradlePropertyPrefix}key.password`]: password,
  };
}

function run(commandLine, options) {
  const [command, ...commandArguments] = commandLine.split(' ');
  const { status } = spawnSync(command, commandArguments, { stdio: 'inherit', ...options });
  if (status !== 0) throw new Error(`"${commandLine}" failed.`);
}

function rejectDebugSignature(signatureVerifier) {
  const { status, stdout } = spawnSync(
    signatureVerifier,
    ['verify', '--print-certs', GRADLE_APK_PATH],
    {
      encoding: 'utf8',
    },
  );
  if (status !== 0) throw new Error('could not verify the APK signature.');
  if (stdout.includes('CN=Android Debug')) {
    throw new Error('the APK is signed with the debug key.');
  }
}

// Outside android/, which the next build deletes.
function copyWithVersion(version) {
  const apkPath = resolve(`prime-flow-gym-${version}.apk`);
  copyFileSync(GRADLE_APK_PATH, apkPath);
  return apkPath;
}
