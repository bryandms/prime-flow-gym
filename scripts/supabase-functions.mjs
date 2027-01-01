// Checks that the Supabase project has every function the app calls. Without one of them, the app
// works but stops syncing.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const SCHEMA = 'gym';
const TIMEOUT = 15_000;
const FUNCTION_NOT_FOUND = 'PGRST202';
const PERMISSION_DENIED = '42501';

export async function checkSupabaseFunctions(project) {
  const calls = findFunctionCalls();
  const areAvailable = await Promise.all(calls.map((call) => isAvailable(project, call)));

  const missingFunctions = calls.filter((_call, index) => !areAvailable[index]);
  if (missingFunctions.length > 0) {
    throw new Error(
      `Supabase lacks: ${missingFunctions.map(describeCall).join(', ')}. ` +
        'Run the pending files of supabase/migrations. CHANGELOG.md says which ones.',
    );
  }
}

/** Read from the code of the app, so there is no second list to keep up to date. */
function findFunctionCalls() {
  const files = readdirSync('src', { recursive: true }).filter((file) => /\.tsx?$/.test(file));
  const calls = files.flatMap((file) => findCallsIn(join('src', file)));
  if (calls.length === 0) throw new Error('found no calls to Supabase functions in src.');
  return calls.sort((first, second) => first.name.localeCompare(second.name));
}

function findCallsIn(file) {
  const calls = [];
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  visit(source);
  return calls;

  function visit(node) {
    if (isFunctionCall(node)) calls.push(readCall(node, file));
    ts.forEachChild(node, visit);
  }
}

function isFunctionCall(node) {
  return (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === 'rpc'
  );
}

function readCall({ arguments: [name, values] }, file) {
  const properties = values ? values.properties : [];
  const isReadable =
    name && ts.isStringLiteral(name) && properties?.every(({ name }) => name?.text);
  if (!isReadable) {
    throw new Error(
      `write the name and the parameters of the function in the call to rpc of ${file}.`,
    );
  }
  return { name: name.text, parameters: properties.map((property) => property.name.text) };
}

/**
 * Asks without a session, so the answer for a function that exists is that there is no permission.
 * With GET, the transaction is read-only even if a project gave that permission by mistake.
 * https://docs.postgrest.org/en/stable/references/transactions.html
 */
async function isAvailable({ url, publishableKey }, { name, parameters }) {
  const address = new URL(`/rest/v1/rpc/${name}`, url);
  // It looks for a function by the names of its parameters too.
  parameters.forEach((parameter) => address.searchParams.set(parameter, 'null'));

  const { status, body } = await request(address, {
    apikey: publishableKey,
    'Accept-Profile': SCHEMA,
  });
  const { code, message } = parseError(body);
  if (code === PERMISSION_DENIED) return true;
  if (code === FUNCTION_NOT_FOUND) return false;

  const details = [status, code, message].filter(Boolean).join(' ');
  throw new Error(`unexpected reply from Supabase when looking for ${name}: ${details}.`);
}

async function request(address, headers) {
  try {
    const response = await fetch(address, { headers, signal: AbortSignal.timeout(TIMEOUT) });
    return { status: response.status, body: await response.text() };
  } catch (error) {
    throw new Error(
      'could not connect to Supabase to check its functions. Try again with internet.',
      {
        cause: error,
      },
    );
  }
}

function parseError(body) {
  try {
    return JSON.parse(body) ?? {};
  } catch {
    return {};
  }
}

function describeCall({ name, parameters }) {
  return `${name}(${parameters.join(', ')})`;
}
