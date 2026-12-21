import { compareText } from './source.mjs';
import assert from 'node:assert/strict';
import {
  existsSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdirSync,
  lstatSync,
  mkdtempSync,
  renameSync,
  rmSync,
  rmdirSync,
  unlinkSync,
} from 'node:fs';
import { resolve, dirname, join, sep } from 'node:path';
import { digest, pretty } from './identity.mjs';

/** All staged files live outside the source and package roots. */
export const portableRoot = resolve(import.meta.dirname, '../../work/portable');
const root = portableRoot;
const stat = (target) => lstatSync(target, { throwIfNoEntry: false });

function prepareRoot() {
  for (const dir of [dirname(root), root]) {
    mkdirSync(dir, { recursive: true });
    assert.ok(
      lstatSync(dir).isDirectory(),
      'expected directory, not a link: ' + dir,
    );
  }
}

/** A second command for the same stage must not swap modules during replay. */
export async function withStage(stamp, run) {
  prepareRoot();
  const lock = output(stamp) + '.lock';
  mkdirSync(lock);
  try {
    return await run();
  } finally {
    rmdirSync(lock);
  }
}

/** Shared graph keyed by the approved rules revision. */
export const output = (stamp) => join(root, 'release-R' + stamp.declared);
/** A comparison receipt belongs to exactly one requested rules version. */
export const report = (stamp) =>
  join(root, 'parity-R' + stamp.declared + '.json');

/** Preserve the first failing window alongside this invocation's output, before rejecting the comparison. */
export const firstDifference = (rules) =>
  join(portableRoot, 'first-difference-R' + rules + '.json');

function readTree(dir) {
  assert.ok(
    existsSync(dir),
    'missing staged tree. Run build:portable for this rules value',
  );
  assert.ok(lstatSync(dir).isDirectory(), 'invalid staged tree');
  const files = new Map();
  function walk(prefix) {
    const entries = readdirSync(join(dir, prefix)).sort(compareText);
    assert.ok(entries.length > 0, 'unowned empty directory ' + prefix);
    for (const name of entries) {
      const file = prefix + name;
      const path = join(dir, file);
      const entry = lstatSync(path);
      if (entry.isDirectory()) walk(file + '/');
      else {
        assert.ok(entry.isFile(), 'unexpected staged entry ' + file);
        files.set(file, readFileSync(path));
      }
    }
  }
  walk('');
  return files;
}

/** Test compilation compares against the prior stage and never regenerates it. */
export function verifyStage(
  expected,
  actual = readTree(output(expected.receipt.stamp)),
) {
  const wanted = expected.files;
  assert.deepEqual(
    [...actual.keys()].sort(compareText),
    [...wanted.keys()].sort(compareText),
    'stale or missing generated files',
  );
  for (const [name, content] of wanted) {
    assert.equal(
      digest(actual.get(name)),
      digest(content),
      'stale generated input or output ' + name,
    );
  }
}

const modules = /^(?:shared|test-only)\/[\w-]+\.luau$/;
const types =
  /^types\/(?:games\/fury\/src\/sim|packages\/core\/src)\/[\w/-]+\.d\.ts$/;
const metadata = new Set(['content.json', 'coverage.json', 'source-map.json']);

function checkFile(name) {
  assert.ok(
    metadata.has(name) || modules.test(name) || types.test(name),
    'unowned file ' + name,
  );
}

function ownedStage(stamp) {
  const previous = readTree(output(stamp));
  const manifest = previous.get('receipt.json');
  assert.ok(manifest, 'unowned stage');
  const receipt = JSON.parse(manifest.toString('utf8'));
  assert.equal(receipt.artifact, 'offline-reference', 'unowned output');
  assert.equal(receipt.format, 1, 'unknown output format');
  assert.equal(receipt.stamp.declared, stamp.declared, 'wrong stage revision');
  previous.delete('receipt.json');
  for (const { file, digest: want } of receipt.outputs) {
    checkFile(file);
    assert.ok(previous.has(file), 'missing output ' + file);
    assert.equal(digest(previous.get(file)), want, 'modified output ' + file);
    previous.delete(file);
  }
  assert.equal(previous.size, 0, 'unowned files in stage');
  return digest(manifest);
}

function evidence(stamp, graphDigest) {
  const candidates = [report(stamp), firstDifference(stamp.declared)];
  const paths = candidates.filter((path) => stat(path));
  for (const path of paths) {
    assert.ok(lstatSync(path).isFile(), 'unexpected evidence path');
    const prior = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(prior.artifact, 'offline-reference', 'unowned report');
    assert.equal(prior.stamp.declared, stamp.declared, 'wrong report revision');
    assert.equal(prior.graphDigest, graphDigest, 'different graph');
  }
  return paths;
}

/** Invalidate earlier results before comparing the same revision. */
export function resetEvidence(stamp, graphDigest) {
  for (const path of evidence(stamp, graphDigest)) unlinkSync(path);
}

/** Only the matching manifest and intact files may be retired. */
export function cleanStage(stamp) {
  const dir = output(stamp);
  if (!stat(dir)) return;
  resetEvidence(stamp, ownedStage(stamp));
  rmSync(dir, { recursive: true });
}

/** Verify a complete scratch tree before replacing an owned older stage. */
export function buildStage(expected) {
  const { stamp } = expected.receipt;
  const target = output(stamp);
  prepareRoot();
  const temporary = mkdtempSync(join(root, '.project-'));
  const next = join(temporary, 'next');
  try {
    for (const [name, bytes] of expected.files) {
      if (name !== 'receipt.json') checkFile(name);
      const path = resolve(next, name);
      assert.ok(path.startsWith(next + sep), 'invalid staged path');
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes, { flag: 'wx' });
    }
    verifyStage(expected, readTree(next));
    if (stat(target)) {
      resetEvidence(stamp, ownedStage(stamp));
      renameSync(target, join(temporary, 'previous'));
    }
    try {
      renameSync(next, target);
    } catch (error) {
      if (existsSync(join(temporary, 'previous')))
        renameSync(join(temporary, 'previous'), target);
      throw error;
    }
    verifyStage(expected);
  } finally {
    if (!existsSync(join(temporary, 'previous')) || existsSync(target))
      rmSync(temporary, { recursive: true, force: true });
  }
  return target;
}

/** Write the comparison receipt after the stage has been rechecked. */
export function writeReport(result) {
  writeFileSync(report(result.stamp), pretty(result), { flag: 'wx' });
}
