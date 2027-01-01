// Builds the signed release APK. The signing key stays outside the repo and the
// password reaches Gradle through environment variables, so it is never logged.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseEnv } from 'node:util';

const APK_PATH = 'android/app/build/outputs/apk/release/app-release.apk';
const KEY_FOLDER = join(homedir(), '.config/prime-flow');
const SIGNING_FILE = join(KEY_FOLDER, 'signing.properties');
const REQUIRED_SIGNING_FIELDS = ['storeFile', 'password', 'keyAlias'];
const REQUIRED_VARIABLES = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
// The ones Expo reads for a release build. The later ones win.
const ENVIRONMENT_FILES = ['.env', '.env.production', '.env.local', '.env.production.local'];

try {
  buildSignedApk();
  console.log(`\nAPK: ${APK_PATH}`);
} catch (error) {
  console.error(`\nError: ${error.message}`);
  process.exitCode = 1;
}

function buildSignedApk() {
  checkSupabaseProject();
  const signing = readSigningProperties();
  const signatureVerifier = findSignatureVerifier();
  generateAndroidProject();
  compileApk(signing);
  rejectDebugSignature(signatureVerifier);
}

// Without them the build succeeds, but the app closes when it opens.
function checkSupabaseProject() {
  const files = ENVIRONMENT_FILES.filter((file) => existsSync(file));
  const variables = Object.assign(
    {},
    ...files.map((file) => parseEnv(readFileSync(file, 'utf8'))),
    process.env,
  );
  const missingVariables = REQUIRED_VARIABLES.filter((name) => !variables[name]);
  if (missingVariables.length > 0) {
    throw new Error(`missing in .env: ${missingVariables.join(', ')}. See .env.example.`);
  }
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
  const { status, stdout } = spawnSync(signatureVerifier, ['verify', '--print-certs', APK_PATH], {
    encoding: 'utf8',
  });
  if (status !== 0) throw new Error('could not verify the APK signature.');
  if (stdout.includes('CN=Android Debug')) {
    throw new Error('the APK is signed with the debug key.');
  }
}
