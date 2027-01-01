/** Runs the real `pnpm apk` in a new folder, also the home one, so it never finds the real key. */
import { spawn } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { text } from 'node:stream/consumers';

type BuildFolder = {
  /** Path inside the folder, and content. */
  files: Record<string, string>;
  /** Paths of the files that can be executed. */
  programs?: string[];
};

export async function buildApkWith({ files, programs = [] }: BuildFolder) {
  const folder = mkdtempSync(join(tmpdir(), 'prime-flow-gym-'));
  try {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      writeFileSync(join(folder, path), content);
    }
    programs.forEach((path) => chmodSync(join(folder, path), 0o755));
    if (!existsSync(join(folder, 'src'))) symlinkSync(resolve('src'), join(folder, 'src'));

    const build = spawn('node', [resolve('scripts/build-apk.mjs')], {
      cwd: folder,
      env: {
        NODE_ENV: 'test',
        PATH: `${join(folder, 'bin')}:${process.env.PATH}`,
        HOME: folder,
        ANDROID_HOME: join(folder, 'android-sdk'),
      },
    });
    const [output, errorOutput, [exitCode]] = await Promise.all([
      text(build.stdout),
      text(build.stderr),
      once(build, 'close'),
    ]);
    return { exitCode, output, errorOutput, files: readdirSync(folder) };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

type FunctionParameters = Record<string, string[]>;

/**
 * Answers like PostgREST to somebody without a session. It looks for a function by its name and the
 * names of its parameters, and only then does Postgres check the permission.
 * https://docs.postgrest.org/en/stable/references/errors.html
 */
export async function startFunctionServer(functions: FunctionParameters) {
  const server = createServer(({ method, url, headers }, response) => {
    const { pathname, searchParams } = new URL(String(url), 'http://localhost');
    // Only GET is read-only for every function.
    if (method !== 'GET' || headers['accept-profile'] !== 'gym' || !headers.apikey) {
      response.writeHead(500).end();
      return;
    }
    const parameters = functions[pathname.replace('/rest/v1/rpc/', '')];
    const exists = parameters?.toSorted().join() === [...searchParams.keys()].toSorted().join();
    response.writeHead(exists ? 401 : 404, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify(
        exists
          ? { code: '42501', message: 'permission denied for schema gym' }
          : { code: 'PGRST202', message: `Could not find the function gym${pathname}` },
      ),
    );
  });
  return listen(server);
}

export async function startBrokenServer() {
  return listen(
    createServer((_request, response) => {
      response.writeHead(503).end('<html>Service Unavailable</html>');
    }),
  );
}

async function listen(server: ReturnType<typeof createServer>) {
  await new Promise<void>((onListening) => server.listen(0, '127.0.0.1', onListening));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    stop: () => new Promise((onClosed) => server.close(onClosed)),
  };
}
