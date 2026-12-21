import assert from 'node:assert/strict';
import test from 'node:test';
import { sourceGraph } from '../graph.mjs';
import { read } from '../source.mjs';

void test('Fury sim graph follows value imports through selected Kiln exports and keeps all type edges separate', () => {
  const graph = sourceGraph();
  assert.deepEqual(graph.violations, []);
  assert.equal(new Set(graph.streams.map((row) => row.label)).size, 11);
  const posts = graph.streams.filter((row) => row.label === 'power-post');
  assert.equal(posts.length, 1);
  assert.equal(posts[0].file, 'games/fury/src/sim/types/footwork.ts');
  assert.equal(posts[0].symbol, 'powerCount');
  assert.equal(posts[0].seed, 'seed');
  assert.deepEqual(posts[0].keys, []);
  assert.equal(
    graph.streams.filter((row) => row.label === 'fury:sideshow').length,
    3,
  );
  assert.deepEqual(
    graph.streams.find((row) => row.label === 'fury:special').keys,
    ['paid >>> 0'],
  );
  assert.ok(graph.events.includes('special'));
  assert.ok(graph.events.includes('kill'));
  assert.equal(graph.events.length, new Set(graph.events).size);
  assert.equal(
    graph.eventVariants.length,
    new Set(graph.eventVariants.map((row) => JSON.stringify(row))).size,
  );
  assert.deepEqual(
    graph.eventVariants.filter((row) => row.type === 'special'),
    [
      {
        type: 'special',
        fields: ['footwork?', 'id', 'stage=fire', 'type=special'],
      },
      { type: 'special', fields: ['id', 'stage=ready', 'type=special'] },
    ],
  );
  assert.ok(
    graph.risks.some((row) => row.symbol === 'parseHit' && row.op === 'RegExp'),
  );
  assert.deepEqual(graph.coreValues, ['dmath', 'ease', 'random', 'stream']);
  assert.deepEqual(graph.coreMembers, ['dmath.ipow', 'ease.smoothstep']);
  assert.ok(graph.typeOnly.some((edge) => edge.symbol === 'DeepReadonly'));
  assert.ok(graph.runtime.includes('packages/core/src/random.ts'));
  assert.ok(!graph.runtime.includes('packages/core/src/runner.ts'));
  assert.ok(!graph.runtime.includes('packages/core/src/ports.ts'));
  assert.ok(!graph.runtime.includes('packages/core/src/index.ts'));
  assert.ok(
    graph.risks.some(
      (row) => row.op === 'RegExp' && row.file.endsWith('/phrases.ts'),
    ),
  );
  assert.ok(
    graph.risks.some(
      (row) => row.op === 'Object.values' && row.file.endsWith('/venues.ts'),
    ),
  );
  assert.ok(
    graph.risks.some(
      (row) => row.op === '.sort' && row.file.endsWith('/compose.ts'),
    ),
  );
});

void test('an in-memory core import and Node and timer violations report every source edge without changing disk', () => {
  const path = 'games/fury/src/sim/draws.ts';
  const original = read(path);
  const text =
    original +
    "\nimport { Runner as Hidden } from '../../../../packages/core/src/index';\nimport {readFileSync} from 'node:fs';\nexport const load = () => setTimeout(() => readFileSync('bad'));\nimport type { ReadStream } from 'node:fs';\nimport fs = require('node:fs');\nexport const nonPortable=()=>Math.random();\nexport const late=()=>import('node:path');\n";
  const graph = sourceGraph({ [path]: text });
  const violations = graph.violations.filter((v) => v.file === path);
  const descriptions = violations.map((v) => v.problem).join(' ');
  for (const needle of [
    'Runner',
    'node:fs',
    'setTimeout',
    'Math.random',
    'dynamic import',
    'type dependency node:fs#ReadStream',
    'import equals',
  ])
    assert.ok(descriptions.includes(needle), descriptions);
  for (const violation of violations) {
    assert.equal(violation.chain[0], 'games/fury/src/sim/def.ts');
    assert.equal(violation.chain.at(-1), path);
    assert.ok(violation.chain.includes('games/fury/src/sim/sim.ts'));
  }
  assert.equal(read(path), original);
});

void test('a local shadow of a JS primitive or a custom collection method never silently acquires a Luau builtin', () => {
  const path = 'games/fury/src/sim/draws.ts';
  const source = read(path);
  const sourceText =
    source +
    '\nexport function shadow(Math: { abs(n:number): number }) { return Math.abs(-1); }\nconst localList={map(){return 1}}; export const custom=localList.map();\n';
  const { violations } = sourceGraph({ [path]: sourceText });
  const problems = new Set(violations.map((row) => row.problem));
  assert.ok(problems.has('shadowed primitive Math'));
  assert.ok(problems.has('custom method is not a primitive map'));
  assert.equal(read(path), source);
});
