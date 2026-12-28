/// <reference types="node" />
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function runCommitHook(message: string) {
  const dir = mkdtempSync(join(tmpdir(), 'commit-message-'));
  const file = join(dir, 'COMMIT_EDITMSG');
  writeFileSync(file, message);
  const { status, stdout, stderr } = spawnSync('sh', ['.husky/commit-msg', file], {
    encoding: 'utf8',
  });
  rmSync(dir, { recursive: true });
  return { status, output: stdout + stderr };
}

it('rejects a commit message that does not follow Conventional Commits', () => {
  const { status, output } = runCommitHook('added the start screen');

  expect(status).not.toBe(0);
  expect(output).toContain('type may not be empty');
});

it('accepts a commit message that follows Conventional Commits', () => {
  const { status } = runCommitHook('feat: show the start screen');

  expect(status).toBe(0);
});
