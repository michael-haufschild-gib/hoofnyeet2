/**
 * The canary meta-test (design section 2): a fixture with this repository's
 * gate configuration gains a new package (packages/x, tagged pure), a new
 * game (games/x with sim, view and ui) and a web app and tooling folder (tooling/x),
 * holding one planted violation per gate in every root that gate covers,
 * plus a new top-level code folder outside the manifest roots (the wiring
 * check) and a legacy file outside Fury's closure (the closure check).
 * Each static gate of tooling/verify.sh, run from the fixture root as verify
 * runs it, must fail and name every planted file: a gate whose scope misses
 * a new root lets its plant through and fails here. The steps that run tests
 * or builds instead of scanning code (the rule tests, unit tests, goldens,
 * build, dist check, asset inventory, e2e) have their own tests. The
 * gates run concurrently once.
 */

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { GATES, gateFixture, runIn } from './support/fixture.mjs';
import {
  AST_GREP_PLANTS,
  BIG,
  COPIES,
  CROWDS,
  DOCS,
  FORMAT,
  KEPT,
  LAYERS,
  LINT,
  STRAY,
  STRICT,
  SUPPRESS,
  TWINS,
  TYPES,
  UNCLAIMED,
  UNROOTED,
  WEB_STORAGE,
  WEB_TYPES,
  declareX,
  plantAll,
} from './support/plants.mjs';

/** verify's static gates; closure needs the legacy files the canary plants. */
const CANARY_GATES = {
  ...GATES,
  closure: ['node', ['tooling/gates/closure.mjs', '--check']],
};

let fixture = '';
let runs = {};

/** The expected names the gate output does not mention. */
function unnamed(result, names) {
  return names.filter((name) => !result.output.includes(name));
}

before(() => {
  fixture = gateFixture(declareX, plantAll);
  runs = Object.fromEntries(
    Object.entries(CANARY_GATES).map(([name, gate]) => [
      name,
      runIn(fixture, gate),
    ]),
  );
});

after(() => {
  rmSync(fixture, { recursive: true, force: true });
});

void test('the formatter check fails and names the unformatted plant in the package, app, every game folder and tooling', async () => {
  const result = await runs.format;
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, FORMAT), []);
});

void test('tsc -b fails on a type error planted in the new package, app, every game folder and a tooling module', async () => {
  const result = await runs.typecheck;
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, [...TYPES, ...WEB_TYPES]), []);
});

void test('the strict ratchet fails on an unchecked index read in every game folder and tooling, outside the package projects', async () => {
  const result = await runs['strict-ratchet'];
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, STRICT), []);
});

void test('oxlint over the manifest roots reports an undocumented export in the package, app, every game folder and tooling', async () => {
  const result = await runs.lint;
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, LINT), []);
});

void test('the lint integrity scan finds a suppression comment planted in the package, app, every game folder and tooling', async () => {
  const result = await runs['lint-config-integrity'];
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, SUPPRESS), []);
});

void test('the folder cap fails on a folder of twenty-one source files in the package, app, every game folder and tooling', async () => {
  const result = await runs['folder-structure'];
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, CROWDS), []);
});

void test('the wiring check fails on a new top-level code folder that no manifest root covers', async () => {
  const result = await runs['check-wiring'];
  assert.notEqual(result.code, 0, result.output);
  const [folder] = UNROOTED.split('/');
  assert.equal(
    result.output.includes(
      `${folder}/ holds code (${UNROOTED}) but is not in tooling/gates/manifest.json \`roots\``,
    ),
    true,
    result.output,
  );
});

void test('the closure check fails on a legacy file Fury does not reach and spares the one it imports', async () => {
  const result = await runs.closure;
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, [STRAY]), []);
  assert.equal(result.output.includes(KEPT), false, result.output);
});

void test('the ast-grep ratchet reports every rule, old and kiln, at the plant in the root that rule scopes', async () => {
  const result = await runs['ast-grep-ratchet'];
  assert.notEqual(result.code, 0, result.output);
  const missed = Object.entries(AST_GREP_PLANTS)
    .map(([rule, [path]]) => `${rule} in ${path}`)
    .filter((line) => !result.output.includes(line));
  assert.deepEqual(missed, []);
  assert.deepEqual(unnamed(result, [`no-raw-storage in ${WEB_STORAGE}`]), []);
});

void test('the duplication ratchet reports a block copied between the package and the game, two game folders, two app files and two tooling files', async () => {
  const result = await runs.duplication;
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, COPIES.flat()), []);
});

void test('the file-size ratchet fails on a file over 350 code lines in the package, app, every game folder and tooling', async () => {
  const result = await runs['file-size'];
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, BIG), []);
});

void test('the unique-export ratchet names every file of one function name exported by the package, app and three game folders', async () => {
  const result = await runs['unique-exports'];
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(unnamed(result, TWINS), []);
});

void test('dependency-cruiser reports the forbidden import planted in the package, app, every game folder and tooling', async () => {
  const result = await runs.architecture;
  assert.notEqual(result.code, 0, result.output);
  const rules = [
    'engine-not-to-games',
    'sim-pure',
    'no-ui-below',
    'ui-reads-snapshots',
    'not-to-unresolvable',
    'browser-code-not-to-node',
  ];
  assert.deepEqual(unnamed(result, [...LAYERS, ...rules]), []);
});

void test('the doc check fails on a missing path, an unexported symbol and an unknown gate in the new roots docs', async () => {
  const result = await runs['doc-refs'];
  assert.notEqual(result.code, 0, result.output);
  assert.deepEqual(
    unnamed(result, [...DOCS, '@kiln/x#plantMissing', '[gate:no-such-gate]']),
    [],
  );
});

void test('gates:check fails on an unknown game folder, a port with no fake and a generated file with no generator', async () => {
  const result = await runs['gates:check'];
  assert.notEqual(result.code, 0, result.output);
  const expected = [
    'games/x/src/net is not a folder',
    '@kiln/x exports PlantPort',
    `${UNCLAIMED} is a generated file`,
  ];
  assert.deepEqual(unnamed(result, expected), []);
});
