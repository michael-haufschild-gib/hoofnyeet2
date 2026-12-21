import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  readFileSync,
  writeFileSync,
  unlinkSync,
  mkdtempSync,
  rmSync,
} from 'node:fs';
import { join, isAbsolute, basename } from 'node:path';
import { digest as hash } from '../identity.mjs';
import { portableRoot } from '../stage.mjs';
/** Pin the official Luau CLI and its original distribution archive. */
export const release = {
  tag: '0.749',
  official: 'https://github.com/luau-lang/luau/releases/tag/0.749',
  archive: 'luau-macos.zip',
  sha256: '3049e9e32e15d88dbc2b585f1666b6963220382baa72f1a3be0a61e84e3038fc',
  executable_sha256:
    '435982b5093d960789534f2aae5f62d906d93b70577fab20c09de07ba0e403ab',
};
const bin = process.env.FURY_LUAU;
let out;
/** Copy only verified inputs into a fresh, process-owned replay directory. */
export function installDriver(graph) {
  assert.equal(out, undefined, 'test driver already installed');
  assert.ok(
    bin && isAbsolute(bin),
    'Set FURY_LUAU to the absolute path of the official macOS Luau 0.749 executable',
  );
  assert.equal(
    hash(readFileSync(bin)),
    release.executable_sha256,
    'Expected official pinned Luau CLI 0.749 for macOS',
  );
  out = mkdtempSync(join(portableRoot, '.driver-'));
  process.once('exit', () => rmSync(out, { recursive: true, force: true }));
  for (const [file, content] of graph.files) {
    if (!file.endsWith('.luau')) continue;
    assert.match(file, /^(shared|test-only)\/[\w-]+\.luau$/);
    writeFileSync(join(out, basename(file)), content, { flag: 'wx' });
  }
}
/** Evaluate a local test probe with the pinned interpreter and a bounded output buffer. */
export function run(text) {
  assert.ok(out, 'missing verified test stage');
  assert.equal(
    hash(readFileSync(bin)),
    release.executable_sha256,
    'pinned Luau binary',
  );
  const temporary = 'probe-' + process.pid + '.luau';
  writeFileSync(join(out, temporary), text, { flag: 'wx' });
  let result;
  try {
    result = spawnSync(bin, [temporary], {
      cwd: out,
      maxBuffer: 96 * 1024 * 1024,
      timeout: 120_000,
      env: { LANG: 'C' },
    });
  } finally {
    unlinkSync(join(out, temporary));
  }
  if (result.error) throw result.error;
  const stdout = result.stdout.toString('utf8');
  const stderr = result.stderr.toString('utf8');
  if (result.status !== 0 || stderr) {
    throw Error(
      'Luau failure ' +
        result.status +
        ' after ' +
        (stdout ? stdout.trim().split('\n').length : 0) +
        ' rows\n' +
        stderr.slice(0, 1800),
    );
  }
  assert.ok(stdout.endsWith('\n'), 'incomplete output');
  return stdout.slice(0, -1).split('\n');
}
