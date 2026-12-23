import assert from 'node:assert/strict';
import { verifyFiles } from '../../../apps/roblox/scripts/artifacts.mjs';
import { studioSourceFiles } from '../../../apps/roblox/scripts/inputs.mjs';
import { rojo } from '../../../apps/roblox/scripts/link.mjs';
import { placeName } from '../../../apps/roblox/scripts/paths.mjs';
import { digest } from '../../portable/identity.mjs';
import { release } from '../../portable/parity/execute.mjs';
import { compilerSources } from '../../portable/parity/project.mjs';
import {
  recordDigest,
  reportedVersion,
  requireEvidence,
  reviewBytes,
  reviewData,
  reviewFolder,
} from './evidence.mjs';

/** A retained receipt may name only source files known to the current checkout. */
export function reviewSourceList(
  { root, tracked },
  rows,
  prefix = '',
  expected,
) {
  if (expected)
    requireEvidence(
      rows.map((row) => row.name),
      expected,
      'stale-studio-sources',
    );
  assert.ok(rows.length > 0);
  const seen = new Set();
  for (const row of rows) {
    const name = prefix + (row.source ?? row.name);
    requireEvidence(tracked.has(name), true, 'stale-studio-sources');
    assert.ok(!seen.has(name));
    seen.add(name);
    requireEvidence(
      digest(reviewBytes(root, name)),
      row.digest,
      'stale-studio-sources',
    );
  }
}

function portableReplay(context, origins, luau) {
  const { game, root } = context;
  const base = reviewFolder(root, 'work/portable');
  const rules = 'R' + game.declared;
  const parity = reviewBytes(base, 'parity-' + rules + '.json');
  const receipt = reviewBytes(base, 'release-' + rules + '/receipt.json');
  requireEvidence(
    digest(parity),
    origins.comparison,
    'stale-portable-comparison',
  );
  requireEvidence(digest(receipt), origins.graph, 'stale-portable-graph');
  const replay = JSON.parse(parity.toString('utf8'));
  const graph = JSON.parse(receipt.toString('utf8'));
  assert.equal(replay.artifact, 'offline-reference');
  assert.equal(replay.graphDigest, origins.graph);
  assert.deepEqual(graph.stamp, game);
  assert.deepEqual(replay.stamp, game);
  assert.equal(replay.totals.all, true);
  assert.equal(replay.totals.luau, luau);
  assert.deepEqual(replay.release, release);
  assert.equal(replay.compiler, graph.compiler);
  assert.deepEqual(replay.toolDigests, graph.tools);
  requireEvidence(graph.tools, compilerSources(), 'stale-portable-compiler');
  reviewSourceList(context, replay.sources);
  return reportedVersion(replay.compiler);
}

function placeMetadata(files, read, rules) {
  const stage = read('stage');
  const place = read('place');
  const verified = read('verified');
  const table = new Map(files.map(({ file, digest }) => [file, digest]));
  assert.equal(stage.rules, rules);
  assert.equal(stage.projection, stage.graph);
  assert.equal(stage.sourceGraph, recordDigest(stage.scripts));
  assert.equal(stage.sourceGraph, verified.sourceGraph);
  assert.equal(stage.graph, verified.graph);
  assert.equal(stage.scripts.length, verified.exactSources);
  assert.equal(stage.sourceGraph, place.sourceGraph);
  assert.equal(place.file, placeName(rules));
  assert.deepEqual(place.rojo, rojo);
  assert.equal(table.get(place.file), place.sha256);
  assert.equal(verified.place, place.sha256);
  assert.equal(table.get('media.json'), stage.media);
  assert.equal(table.get('shows.json'), stage.choreography);
  assert.equal(table.get('rig.json'), stage.poseData);
  return {
    kind: 'offline-studio-place',
    place: place.sha256,
    graph: stage.graph,
    scripts: verified.exactSources,
    media: stage.media,
    rojo: reportedVersion(place.rojo.version),
    luau: reportedVersion(read('checks').version),
  };
}

/** Compare the sealed offline place with this checkout, including artwork outside the rules graph. */
export function studioEvidence(context) {
  const { root, game, catalog } = context;
  const dir = reviewFolder(root, 'output/roblox/R' + game.declared);
  const read = (stem) => reviewData(dir, stem + '.json');
  const { files } = verifyFiles(dir, game.declared);
  const summary = placeMetadata(files, read, game.declared);
  const origins = read('origins');
  assert.equal(origins.rules, game.declared);
  assert.equal(origins.graph, summary.graph);
  assert.equal(origins.saveVersion, game.saveVersion);
  assert.deepEqual(origins.logs, game.logs);
  const inputs = origins.inputs;
  assert.ok(
    inputs.game.some((row) => row.name === 'games/fury/src/view/art.ts'),
  );
  const sources = studioSourceFiles();
  reviewSourceList(context, inputs.game, '', sources.game);
  reviewSourceList(context, inputs.native, 'apps/roblox/', sources.native);
  const portable = read('portable');
  assert.equal(portable.graphDigest, summary.graph);
  reviewSourceList(context, portable.modules);
  const { pages, audio } = read('media');
  const masters = new Map(catalog.map((row) => [row.path, row.digest]));
  for (const row of [...pages.flatMap((page) => page.cells), ...audio]) {
    assert.ok(masters.has(row.path));
    requireEvidence(masters.get(row.path), row.digest, 'stale-studio-media');
  }
  return {
    ...summary,
    comparison: origins.comparison,
    node: reportedVersion(inputs.node),
    sharp: reportedVersion(inputs.sharp.sharp),
    compiler: portableReplay(context, origins, summary.luau),
  };
}
