import { staleCatalog } from '../../../tooling/assets/catalog.mjs';
import {
  digest,
  identity,
  pretty,
  digestSource,
} from '../../../tooling/portable/identity.mjs';
import {
  project,
  compilerSources,
} from '../../../tooling/portable/parity/project.mjs';
import { release } from '../../../tooling/portable/parity/execute.mjs';
import { report, verifyStage } from '../../../tooling/portable/stage.mjs';
import { repo, local, compareText } from '../../../tooling/portable/source.mjs';
import { root as projections } from './projected.mjs';
import { app, json } from './paths.mjs';
import { join, resolve, sep } from 'node:path';
import { readFileSync, globSync, lstatSync } from 'node:fs';
import assert from 'node:assert/strict';

const samples = [
  ...projections,
  'games/fury/assets.json',
  'games/fury/src/assets.gen.ts',
  'games/fury/src/assets.gen.json',
  'games/fury/src/media.ts',
  'games/fury/src/view/footwork/**/*.ts',
  'games/fury/src/rigs/**/*.ts',
  'games/fury/src/content/ponies.ts',
  'games/fury/src/view/art.ts',
  'games/fury/src/view/pictures.ts',
  'games/fury/src/view/players/{program,booking}.ts',
  'games/fury/src/{practice,local-power}.ts',
  'games/fury/src/audio/ids.ts',
  'games/fury/tests/fixtures/fury-save-v*.json',
  'games/fury/tests/support/{fury-bot,shader-canvas}.ts',
  'packages/assets/src/**/*.ts',
  'packages/rig/src/**/*.ts',
  'packages/testkit/src/**/*.ts',
  'tooling/assets/catalog.mjs',
  'tooling/assets/entries.mjs',
  'tooling/assets/image-size.mjs',
  'tooling/assets/source.mjs',
  'tooling/assets/mp3.mjs',
];
function sourceNames(dir, names) {
  const files = new Set();
  for (const pattern of names) {
    const found = globSync(pattern, { cwd: dir });
    assert.ok(found.length, 'missing input ' + pattern);
    for (const name of found) files.add(name);
  }
  return [...files].sort(compareText);
}

/** The complete ordered input lists shared by Studio builds and retained-place reviews. */
export function studioSourceFiles() {
  return {
    native: sourceNames(app, [
      'scripts/**/*.{ts,mjs,luau,py}',
      'src/**/*.luau',
      'tests/**/*.{ts,mjs,luau}',
    ]),
    game: sourceNames(repo, samples),
  };
}

function hashes(dir, names) {
  return names.map((name) => {
    const file = join(dir, name);
    assert.ok(lstatSync(file).isFile(), name);
    return { name, digest: digest(readFileSync(file)) };
  });
}
function samplesNow() {
  const problems = staleCatalog(join(repo, 'games/fury'));
  assert.equal(problems.length, 0, problems.join('\n'));
  const files = studioSourceFiles();
  return {
    native: hashes(app, files.native),
    game: hashes(repo, files.game),
    node: process.versions.node,
    sharp: local('sharp').versions,
  };
}

/** Bind the place to one fresh projection, approved rules and the corresponding independent replay. */
export async function begin(stamp) {
  const graph = await project(stamp);
  verifyStage(graph);
  assert.ok(lstatSync(report(stamp)).isFile(), 'Missing portable replay');
  const result = json(report(stamp));
  assert.equal(result.artifact, 'offline-reference');
  assert.equal(result.graphDigest, graph.graphDigest, 'stale replay');
  assert.deepEqual(result.stamp, stamp, 'source drift');
  assert.equal(result.totals.all, true, 'missing complete portable replay');
  assert.equal(result.totals.luau, release.tag);
  assert.deepEqual(
    result.reports.map((r) => r.name).sort(compareText),
    stamp.logs.map((r) => r.name),
  );
  const owner = {
    rules: stamp.declared,
    graph: graph.graphDigest,
    comparison: digest(pretty(result)),
    inputs: samplesNow(),
  };
  return { owner, graph };
}

/** Do not seal a place if another task changed any of the inputs while Rojo ran. */
export function recheck({ owner, graph }, dir) {
  const { stamp, tools, inputs } = graph.receipt;
  assert.deepEqual(identity(owner.rules), stamp, 'source drift');
  assert.deepEqual(compilerSources(), tools, 'compiler changed');
  verifyStage(graph);
  assert.equal(
    digest(readFileSync(report(stamp))),
    owner.comparison,
    'replay changed',
  );
  for (const row of [
    ...inputs,
    ...graph.modules,
    ...graph.types,
    ...json(join(dir, 'portable.json')).modules,
  ])
    assert.equal(digestSource(row.source), row.digest, row.source);
  assert.deepEqual(
    samplesNow(),
    owner.inputs,
    'Studio sources changed during build',
  );
  const masters = new Map();
  const { pages, audio } = json(join(dir, 'media.json'));
  for (const cell of [...pages.flatMap((page) => page.cells), ...audio]) {
    const file = resolve(repo, 'public' + cell.path);
    assert.ok(file.startsWith(join(repo, 'public') + sep), 'outside public');
    if (!masters.has(file)) masters.set(file, digest(readFileSync(file)));
    assert.equal(masters.get(file), cell.digest, cell.path);
  }
}
