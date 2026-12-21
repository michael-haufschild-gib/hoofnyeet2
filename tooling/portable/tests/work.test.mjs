import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';

import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import {
  buildStage,
  report,
  writeReport,
  withStage,
  portableRoot,
  output,
} from '../stage.mjs';
import { digest, pretty } from '../identity.mjs';

void test('portable compilation writes only to ignored per-rules output outside authored sources', () => {
  const work = resolve(import.meta.dirname, '../../../work/portable');
  assert.equal(portableRoot, work);
  assert.equal(output({ declared: 102 }), join(work, 'release-R102'));
});
function staged(t) {
  const stamp = { declared: Number.MAX_SAFE_INTEGER - process.pid };
  const target = output(stamp);
  assert.equal(existsSync(target), false);
  const file = 'shared/module.luau';
  const text = 'return 9';
  const receipt = {
    artifact: 'offline-reference',
    format: 1,
    stamp,
    outputs: [{ file, digest: digest(text) }],
  };
  const files = new Map([
    [file, text],
    ['receipt.json', pretty(receipt)],
  ]);
  const graph = { receipt, files };
  buildStage(graph);
  t.after(() => rmSync(target, { recursive: true, force: true }));
  return { target, stamp, graph, module: join(target, file) };
}

void test('rebuilding a stage with an extra file preserves the unknown file and refuses replacement', (t) => {
  const { target, graph, module } = staged(t);
  const extra = join(target, 'shared/note.txt');
  writeFileSync(extra, 'keep', { flag: 'wx' });
  assert.throws(() => buildStage(graph), /unowned/);
  assert.equal(readFileSync(extra, 'utf8'), 'keep');
  assert.equal(readFileSync(module, 'utf8'), 'return 9');
});

void test('writing a parity report refuses to overwrite a file that belongs to another run', (t) => {
  const { stamp, graph } = staged(t);
  const prior = report(stamp);
  writeFileSync(prior, 'keep', { flag: 'wx' });
  t.after(() => rmSync(prior, { force: true }));
  assert.throws(
    () => writeReport({ stamp, graphDigest: digest(pretty(graph.receipt)) }),
    /EEXIST/,
  );
  assert.equal(readFileSync(prior, 'utf8'), 'keep');
});

function clean(stamp) {
  return spawnSync(
    process.execPath,
    [
      resolve(import.meta.dirname, '../cli.mjs'),
      'clean',
      '--rules',
      String(stamp.declared),
    ],
    { encoding: 'utf8' },
  );
}

void test('portable clean removes only matching revision data and leaves neighboring results intact', (t) => {
  const { target, stamp, graph } = staged(t);
  const foreign = join(portableRoot, 'keep-' + process.pid);
  writeFileSync(foreign, 'mine', { flag: 'wx' });
  t.after(() => rmSync(foreign, { force: true }));
  writeReport({
    stamp,
    artifact: 'offline-reference',
    graphDigest: digest(pretty(graph.receipt)),
  });
  const result = clean(stamp);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(target), false);
  assert.equal(existsSync(report(stamp)), false);
  assert.equal(readFileSync(foreign, 'utf8'), 'mine');
});

void test('portable clean rejects modified output without removing any matching files', (t) => {
  const { stamp, module } = staged(t);
  writeFileSync(module, 'replacement');
  const result = clean(stamp);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /modified output/);
  assert.equal(readFileSync(module, 'utf8'), 'replacement');
});

void test('a changed manifest cannot claim an unrelated file during cleanup', (t) => {
  const { stamp, target, graph } = staged(t);
  const name = 'notes.txt';
  const path = join(target, name);
  writeFileSync(path, 'unrelated', { flag: 'wx' });
  graph.receipt.outputs.push({ file: name, digest: digest('unrelated') });
  writeFileSync(join(target, 'receipt.json'), pretty(graph.receipt));
  const result = clean(stamp);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unowned/);
  assert.equal(readFileSync(path, 'utf8'), 'unrelated');
});

void test('a concurrent clean command cannot swap the graph while replay holds the stage', async (t) => {
  const { stamp, module } = staged(t);
  await withStage(stamp, () => {
    const second = clean(stamp);
    assert.equal(second.status, 1);
    assert.match(second.stderr, /EEXIST/);
  });
  assert.equal(readFileSync(module, 'utf8'), 'return 9');
  assert.equal(clean(stamp).status, 0);
});
