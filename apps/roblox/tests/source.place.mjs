import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  verify,
  prepare,
  checkOrigin,
  tree,
  json,
  home,
  source,
} from '../scripts/sources.mjs';
import { compile } from '../scripts/lower.mjs';

void test('Studio source checks reject changed catalog inputs and generated entries', () => {
  const { game } = json(join(home, 'owner.json')).inputs;
  const origins = new Map(game.map((row) => [row.name, row.digest]));
  for (const file of [
    'games/fury/assets.json',
    'games/fury/src/assets.gen.ts',
    'games/fury/src/assets.gen.json',
    'games/fury/src/media.ts',
    'packages/assets/src/catalog.ts',
    'packages/assets/src/media-url.ts',
  ]) {
    const row = { source: file, digest: origins.get(file) };
    const text = source(file);
    checkOrigin(row, text);
    assert.throws(() => checkOrigin(row, text + ' '), /stale source/);
  }
});

void test('the place rejects an unstamped or incomplete comparison', () => {
  const { report, receipt } = prepare();
  assert.throws(
    () => verify({ ...report, graphDigest: '0' }, receipt),
    /graph/,
  );
  assert.throws(
    () => verify({ ...report, reports: report.reports.slice(1) }, receipt),
    /recordings/,
  );
  assert.throws(
    () =>
      verify({ ...report, totals: { ...report.totals, all: false } }, receipt),
    /comparison/,
  );
  verify(report, receipt);
});
void test('a future game revision cannot consume an earlier place graph', () => {
  const { report, receipt } = prepare();
  assert.throws(
    () =>
      verify(report, {
        ...receipt,
        stamp: { ...receipt.stamp, declared: 999 },
      }),
    /graph|drift/,
  );
});
void test('only checked game modules can enter the shared tree', () => {
  const row = { source: 'games/fury/src/sim/def.ts', digest: 'a' };
  assert.throws(() => checkOrigin(row, 'changed'), /stale/);
  const proof = tree();
  assert.equal(proof.files.has('game_def.luau'), true);
  assert.equal(
    [...proof.files.keys()].filter((name) =>
      /replay|trace|wire|golden/.test(name),
    ).length,
    0,
  );
  const projected = compile(proof.files);
  assert.equal(
    projected.entries.find((e) => e.source === 'packages/core/src/runner.ts')
      .name,
    'core_runner',
  );
  assert.equal(projected.entries.length >= 14, true);
});
