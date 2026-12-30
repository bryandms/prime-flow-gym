/** A real Postgres, set up like a new Supabase project, with the migrations of the app applied. */
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';

type Row = Record<string, unknown>;
type Reply = { rows: Row[] } | { errorMessage: string };

const MIGRATIONS_FOLDER = join(__dirname, '../supabase/migrations');

export const users = {
  owner: 'f3b0c1de-0000-4000-8000-000000000001',
  stranger: 'f3b0c1de-0000-4000-8000-000000000002',
};

let worker: Worker;

export async function startPostgres() {
  await startPostgresBefore(null);
}

/** Leaves out that migration and the later ones, until the returned function is called. */
export async function startPostgresBefore(migration: string | null) {
  const fileNames = readdirSync(MIGRATIONS_FOLDER).sort();
  const pendingFrom = migration === null ? fileNames.length : fileNames.indexOf(migration);
  if (pendingFrom === -1) throw new Error(`There is no migration ${migration}.`);

  worker = new Worker(join(__dirname, 'postgres-worker.mjs'));
  await runSql(supabaseSetup);
  await applyMigrations(fileNames.slice(0, pendingFrom));
  return () => applyMigrations(fileNames.slice(pendingFrom));
}

async function applyMigrations(fileNames: string[]) {
  await runSql('SET ROLE project_owner');
  for (const fileName of fileNames) {
    await runSql(readFileSync(join(MIGRATIONS_FOLDER, fileName), 'utf8'));
  }
  await runSql('RESET ROLE');
}

export async function stopPostgres() {
  await worker.terminate();
}

/** Runs one statement like the Supabase API does for a signed-in user. */
export async function runAsUser(userId: string, sql: string, parameters: unknown[] = []) {
  const claims = JSON.stringify({ sub: userId, role: 'authenticated' });
  await runSql(`SET ROLE authenticated; SET request.jwt.claims = '${claims}'`);
  try {
    return await runSql(sql, parameters);
  } finally {
    await runSql('RESET ROLE; RESET request.jwt.claims');
  }
}

/** Runs with full access. Requests must not overlap, because replies come in order. */
export async function runSql(sql: string, parameters?: unknown[]) {
  worker.postMessage({ sql, parameters });
  const [reply]: Reply[] = await once(worker, 'message');
  if ('errorMessage' in reply) throw new Error(reply.errorMessage);
  return reply.rows;
}

/**
 * The part of a Supabase project the migrations depend on. Taken from the init scripts and
 * migrations of github.com/supabase/postgres, and `auth.uid()` from github.com/supabase/auth.
 * `project_owner` stands for Supabase's `postgres`, which is not a superuser there.
 */
const supabaseSetup = `
  CREATE ROLE anon NOLOGIN;
  CREATE ROLE authenticated NOLOGIN;
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
  CREATE ROLE supabase_auth_admin NOINHERIT CREATEROLE LOGIN;
  CREATE ROLE project_owner NOSUPERUSER CREATEDB CREATEROLE LOGIN BYPASSRLS;
  GRANT anon, authenticated, service_role TO project_owner;
  GRANT ALL ON DATABASE postgres TO project_owner;

  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    select
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    )::uuid
  $$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  GRANT ALL ON SCHEMA auth TO supabase_auth_admin, project_owner;
  GRANT ALL ON ALL TABLES IN SCHEMA auth TO project_owner;
  ALTER TABLE auth.users OWNER TO supabase_auth_admin;
  ALTER FUNCTION auth.uid OWNER TO supabase_auth_admin;

  INSERT INTO auth.users (id) VALUES ('${users.owner}'), ('${users.stranger}');
`;
