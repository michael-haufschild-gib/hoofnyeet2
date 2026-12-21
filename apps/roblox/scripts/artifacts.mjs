import assert from 'node:assert/strict';
import { join } from 'node:path';
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { digest, pretty } from '../../../tooling/portable/identity.mjs';
import {
  compareText,
  writeSummary,
} from '../../../tooling/portable/source.mjs';
import { json, placeName } from './paths.mjs';
import { python } from './runner.mjs';

const ownerName = 'receipt.json';
const artifact = 'fury-studio-offline';
const records = [
  'checks',
  'health',
  'linked',
  'media',
  'portable',
  'rig',
  'shows',
];
const metadata = ['origins', 'stage', 'place', 'verified', 'default.project'];
const bodyHash = (path) => digest(readFileSync(path));
const write = (file, value) =>
  writeFileSync(file, pretty(value), { flag: 'wx' });

/** Flat local inventory permitted under one rules revision. */
export const payloads = (rules) => [
  placeName(rules),
  ...[...records, ...metadata].map((stem) => stem + '.json'),
];

function files(dir, rules) {
  return payloads(rules).map((file) => {
    const path = join(dir, file);
    const stat = lstatSync(path);
    assert.ok(stat.isFile() && stat.nlink === 1, 'unexpected entry ' + file);
    return { file, digest: bodyHash(path) };
  });
}

/** Commit the inventory only after all place and diagnostic files exist. */
export function sealFiles(dir, rules) {
  write(join(dir, ownerName), {
    artifact,
    format: 1,
    rules,
    files: files(dir, rules),
  });
}

/** Only exact flat inventories can be audited or removed. Never follow an output link. */
export function verifyFiles(dir, rules) {
  assert.ok(lstatSync(dir).isDirectory(), 'unowned output');
  const names = [ownerName, ...payloads(rules)].sort(compareText);
  assert.deepEqual(
    readdirSync(dir).sort(compareText),
    names,
    'unowned file or missing output',
  );
  const path = join(dir, ownerName);
  assert.ok(lstatSync(path).isFile(), 'unexpected receipt');
  const actual = json(path);
  const expected = { artifact, format: 1, rules, files: files(dir, rules) };
  assert.deepEqual(actual, expected, 'modified Studio output');
  return actual;
}

/** Remove only an intact and recognized build. Unexpected entries abort before any deletion. */
export function clean(dir, rules) {
  const verified = verifyFiles(dir, rules);
  for (const { file } of verified.files) unlinkSync(join(dir, file));
  unlinkSync(join(dir, ownerName));
  rmdirSync(dir);
  writeSummary('Removed local Studio output R' + rules);
}

function coverage(dir, stage) {
  const read = (name) => json(join(dir, name + '.json'));
  const linked = read('linked');
  const health = read('health');
  const origins = read('origins');
  assert.equal(stage.graph, stage.projection);
  assert.equal(stage.graph, origins.graph);
  assert.equal(stage.graph, read('portable').graphDigest);
  assert.equal(stage.graph, health.graph);
  assert.equal(stage.sourceGraph, digest(pretty(stage.scripts)));
  for (const key of ['sourceGraph', 'graph', 'projection'])
    assert.equal(linked[key], stage[key]);
  assert.equal(linked.cases, stage.recordings);
  assert.equal(linked.cases, linked.records.length);
  assert.equal(linked.overtime.length, 20);
  const logNames = linked.records.map((row) => row.name);
  assert.deepEqual(
    logNames.toSorted(compareText),
    origins.logs.map((r) => r.name),
  );
  assert.deepEqual(
    health.reports.map((row) => row.name),
    origins.logs.map((r) => r.name),
  );
  assert.equal(health.ticks, linked.totals.ticks);
  assert.equal(health.edges, linked.totals.inputs);
  for (const [name, count] of Object.entries(linked.totals)) {
    assert.equal(count, origins.totals[name], name);
    assert.equal(
      count,
      linked.records.reduce((sum, row) => sum + row[name], 0),
      name,
    );
  }
  for (const [file, key] of [
    ['media', 'media'],
    ['shows', 'choreography'],
    ['rig', 'poseData'],
  ])
    assert.equal(bodyHash(join(dir, file + '.json')), stage[key], file);
}

function readback(dir, rules) {
  const stage = join(dir, 'stage.json');
  const record = json(stage);
  const place = join(dir, placeName(rules));
  const binary = json(join(dir, 'place.json'));
  assert.equal(record.rules, rules);
  assert.equal(binary.file, placeName(rules));
  assert.equal(binary.sourceGraph, record.sourceGraph);
  assert.equal(binary.bytes, lstatSync(place).size);
  assert.equal(binary.sha256, bodyHash(place));
  coverage(dir, record);
  const evidence = JSON.parse(python('inspect', [place, stage]));
  assert.equal(evidence.exactSources, record.scripts.length);
  return {
    place: binary.sha256,
    graph: record.graph,
    sourceGraph: record.sourceGraph,
    ...evidence,
  };
}

/** Read the serialized XML independently of the generated source tree. */
export function audit(dir, rules) {
  verifyFiles(dir, rules);
  const evidence = readback(dir, rules);
  assert.deepEqual(json(join(dir, 'verified.json')), evidence);
  writeSummary(
    'Verified R' + rules,
    evidence.exactSources,
    'Studio scripts',
    evidence.place,
  );
}

/** Move one place and its source checks out of the disposable work directory. */
export function seal(home, owner, stamp, totals) {
  const next = join(home, 'next');
  const work = join(home, 'work');
  const { relative } = json(join(work, 'stage.json'));
  assert.match(relative, /^place-r\d+-[a-zA-Z0-9]+$/);
  const stage = join(work, relative);
  mkdirSync(next);
  const { rules } = owner;
  const move = (from, name, to = name) =>
    renameSync(join(from, name), join(next, to));
  move(stage, 'receipt.json', 'stage.json');
  for (const name of ['default.project.json', 'place.json', placeName(rules)])
    move(stage, name);
  for (const name of records) move(work, name + '.json');
  write(join(next, 'origins.json'), {
    ...owner,
    logs: stamp.logs,
    saveVersion: stamp.saveVersion,
    totals,
  });
  const evidence = readback(next, rules);
  write(join(next, 'verified.json'), evidence);
  sealFiles(next, rules);
  verifyFiles(next, rules);
  writeSummary(
    'Read back',
    evidence.exactSources,
    'Studio scripts',
    evidence.place,
  );
  return next;
}
