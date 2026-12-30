// Runs a git or gh command as the project's GitHub App instead of as Bryan:
//   node scripts/as-bot.mjs git push -u origin my-branch
// The key stays outside the repo, and the token lasts one hour and only reaches the command.
import { Buffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const REPOSITORY = { owner: 'bryandms', name: 'prime-flow-gym' };
const BOT_FOLDER = join(homedir(), '.config/prime-flow-gym-bot');
const PERMISSIONS = { contents: 'write', issues: 'write', pull_requests: 'write' };

try {
  const [program, ...programArguments] = process.argv.slice(2);
  rejectForbiddenCommand(program, programArguments);
  const environment = await createBotEnvironment();
  const { status } = spawnSync(program, programArguments, { stdio: 'inherit', env: environment });
  process.exitCode = status ?? 1;
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
}

// A reminder for agents, not a lock: the ruleset on main is what protects it.
function rejectForbiddenCommand(program, programArguments) {
  if (program !== 'git' && program !== 'gh') throw new Error('only git and gh can run as the bot.');
  if (program === 'gh' && programArguments[0] === 'pr' && programArguments[1] === 'merge') {
    throw new Error('only Bryan merges pull requests.');
  }
}

async function createBotEnvironment() {
  const appToken = createAppToken();
  const { slug } = await requestGitHub('/app', { token: appToken });
  const repositoryPath = `/repos/${REPOSITORY.owner}/${REPOSITORY.name}`;
  const installation = await requestGitHub(`${repositoryPath}/installation`, { token: appToken });
  const { token } = await requestGitHub(`/app/installations/${installation.id}/access_tokens`, {
    token: appToken,
    body: { repositories: [REPOSITORY.name], permissions: PERMISSIONS },
  });
  const account = await requestGitHub(`/users/${encodeURIComponent(`${slug}[bot]`)}`, { token });

  return {
    ...process.env,
    GH_TOKEN: token,
    ...gitIdentity(account),
    ...gitCredentials(token),
  };
}

function createAppToken() {
  const { clientId, privateKey } = readAppFiles();
  const now = Math.floor(Date.now() / 1_000);
  // GitHub asks for a start one minute ago, in case the clocks differ, and allows ten minutes.
  const claims = { iat: now - 60, exp: now + 300, iss: clientId };
  const content = `${encodeJson({ alg: 'RS256', typ: 'JWT' })}.${encodeJson(claims)}`;
  const signature = createSign('RSA-SHA256').update(content).sign(privateKey, 'base64url');
  return `${content}.${signature}`;
}

function readAppFiles() {
  const clientIdFile = join(BOT_FOLDER, 'client-id');
  if (!existsSync(clientIdFile)) throw new Error(`${clientIdFile} does not exist.`);

  const keyNames = readdirSync(BOT_FOLDER).filter((name) => name.endsWith('.pem'));
  if (keyNames.length !== 1) throw new Error(`${BOT_FOLDER} must have exactly one .pem file.`);

  const keyFile = join(BOT_FOLDER, keyNames[0]);
  const isReadableByOthers = (statSync(keyFile).mode & 0o077) !== 0;
  if (isReadableByOthers)
    throw new Error(`other users can read the key. Run: chmod 600 ${keyFile}`);

  return {
    clientId: readFileSync(clientIdFile, 'utf8').trim(),
    privateKey: readFileSync(keyFile, 'utf8'),
  };
}

function encodeJson(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

async function requestGitHub(path, { token, body }) {
  const response = await fetch(`https://api.github.com${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
  const reply = await response.json();
  if (!response.ok) throw new Error(`GitHub refused ${path}: ${response.status} ${reply.message}`);
  return reply;
}

function gitIdentity({ id, login }) {
  const email = `${id}+${login}@users.noreply.github.com`;
  return {
    GIT_AUTHOR_NAME: login,
    GIT_AUTHOR_EMAIL: email,
    GIT_COMMITTER_NAME: login,
    GIT_COMMITTER_EMAIL: email,
  };
}

// Through the environment, so the token never appears in the process list or the git config.
function gitCredentials(token) {
  const credentials = Buffer.from(`x-access-token:${token}`).toString('base64');
  return {
    GIT_CONFIG_COUNT: '2',
    GIT_CONFIG_KEY_0: 'credential.helper',
    GIT_CONFIG_VALUE_0: '',
    GIT_CONFIG_KEY_1: 'http.https://github.com/.extraheader',
    GIT_CONFIG_VALUE_1: `Authorization: Basic ${credentials}`,
  };
}
