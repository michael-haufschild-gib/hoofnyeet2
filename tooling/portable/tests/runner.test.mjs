import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function tryRunner(path) {
  const url = new URL('../parity/execute.mjs', import.meta.url).href;
  const source =
    'import {installDriver} from ' +
    JSON.stringify(url) +
    '; installDriver({declared:1});';
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', source],
    { env: { FURY_LUAU: path }, encoding: 'utf8' },
  );
  assert.equal(result.status, 1);
  return result.stderr;
}

void test('replay requires an explicit Luau executable path and never guesses a neighboring tool', () => {
  assert.match(tryRunner(''), /FURY_LUAU/);
  assert.match(tryRunner('luau'), /absolute/);
});

void test('replay checks the Luau executable digest before starting any program', () => {
  assert.match(
    tryRunner(fileURLToPath(import.meta.url)),
    /Expected official pinned Luau CLI/,
  );
});
