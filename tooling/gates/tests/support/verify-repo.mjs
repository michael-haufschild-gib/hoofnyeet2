/**
 * The stub repositories of the tooling/verify.sh tests: the real verify.sh,
 * manifest and summary writer, with every other script and tool a stub, and
 * helpers that run verify there to the end or in the background.
 */

import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import * as fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copy, put } from '../../../lint-rules/test-support.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..', '..');
const MANIFEST = 'tooling/gates/manifest.json';
/** The lock file a full verify run holds. */
export const LOCK = '.logs/verify.lock';
const STUB = '#!/bin/sh\n[ "$2" != lint ] || { echo planted lint; exit 1; }\n';
/** A format step that waits until the test creates `release`. */
export const HELD = '#!/bin/sh\nwhile [ ! -e release ]; do sleep 0.05; done\n';

/** The UTF-8 text of a file. */
export function read(path) {
  return fs.readFileSync(path, 'utf8');
}

/** The verify steps the manifest budgets. */
export const { steps } = JSON.parse(read(join(repoRoot, MANIFEST)));

/**
 * A fixture repository with the real verify.sh, manifest and summary writer;
 * every other script is empty, duplication and `pnpm -s lint` fail, and
 * `files` overrides any of them.
 */
export function stubRepo(dir, files = {}) {
  const summary = 'tooling/guardrails/verify-summary.mjs';
  copy(dir, MANIFEST, 'tooling/verify.sh', 'tooling/gates/roots.mjs', summary);
  const dup = "console.error('planted dup');\nprocess.exitCode = 1;\n";
  put(dir, 'tooling/guardrails/duplication.mjs', dup);
  const verify = read(join(repoRoot, 'tooling/verify.sh'));
  for (const [, path] of verify.matchAll(/node (\S+\.mjs)/g))
    if (!fs.existsSync(join(dir, path))) put(dir, path, '');
  for (const bin of ['tsc', 'oxfmt', 'ast-grep', 'depcruise', 'pnpm'])
    put(dir, `node_modules/.bin/${bin}`, STUB);
  for (const [path, text] of Object.entries(files)) put(dir, path, text);
  for (const bin of fs.readdirSync(join(dir, 'node_modules/.bin')))
    fs.chmodSync(join(dir, 'node_modules/.bin', bin), 0o755);
}

/** Arguments and environment that run the fixture's verify.sh in `mode`. */
export function verifyCall(dir, mode) {
  const PATH = `${join(dir, 'node_modules/.bin')}:${process.env.PATH}`;
  const args = [join(dir, 'tooling/verify.sh'), mode];
  return [args, { cwd: dir, encoding: 'utf8', env: { ...process.env, PATH } }];
}

/** Runs the fixture's verify.sh to the end. */
export function verify(dir, mode = '--all') {
  return spawnSync('bash', ...verifyCall(dir, mode));
}

/** Runs async `check` in a fresh temporary directory, removed afterwards. */
export async function inTempDir(check) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'kiln-verify-'));
  try {
    return await check(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Resolves once `child` printed `text` to `{ exited }`, the promise of its
 * `{ status, stdout }`; rejects if it ends first.
 */
export async function printed(child, text) {
  let stdout = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => (stdout += chunk));
  const exited = once(child, 'close').then(([status]) => ({ status, stdout }));
  while (!stdout.includes(text)) {
    const data = once(child.stdout, 'data').then(() => null);
    const ended = await Promise.race([data, exited]);
    if (ended)
      throw new Error(`ended (${ended.status}) before "${text}": ${stdout}`);
  }
  return { exited };
}
