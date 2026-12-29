/// <reference types="node" />
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function runCommitHook(message: string) {
  const folder = mkdtempSync(join(tmpdir(), 'commit-message-'));
  const messageFile = join(folder, 'COMMIT_EDITMSG');
  writeFileSync(messageFile, message);
  const { status, stdout, stderr } = spawnSync('sh', ['.husky/commit-msg', messageFile], {
    encoding: 'utf8',
  });
  rmSync(folder, { recursive: true });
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
