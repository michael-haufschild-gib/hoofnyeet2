import assert from 'node:assert/strict';
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { digest, pretty } from '../portable/identity.mjs';
import { compareText } from '../portable/source.mjs';

const receiptName = 'receipt.json';
const reserved = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

function location(stamp) {
  assert.ok(
    ['desktop', 'mobile', 'youtube'].includes(stamp.target),
    'Unknown player',
  );
  return stamp.target;
}

function directory(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return false;
  assert.ok(stat.isDirectory(), 'Unsafe output directory');
  return true;
}

function segment(name) {
  return (
    /^[\w@-][\w@.-]*$/.test(name) && !name.endsWith('.') && !reserved.test(name)
  );
}

function pathsFor(files, target) {
  if (target === 'youtube') {
    assert.equal(files.size, 1, 'Expected only the playable ZIP');
    assert.ok(files.has('app/hoof-and-yeet.zip'), 'Missing playable ZIP');
    return;
  }
  const names = new Map();
  for (const file of files.keys()) {
    const parts = file.split('/');
    assert.ok(
      file.startsWith('app/') && parts.every(segment),
      'Unsafe player path ' + file,
    );
    let path = '';
    for (const part of parts) {
      path += '/' + part;
      const lower = path.toLowerCase();
      const previous = names.get(lower);
      assert.ok(
        previous === undefined || previous === path,
        'Duplicate player path ' + file,
      );
      names.set(lower, path);
    }
  }
  assert.ok(files.has('app/player/index.html'), 'Missing packaged player');
}

function receipt(stamp, files) {
  pathsFor(files, location(stamp));
  const rows = [...files.keys()].sort(compareText).map((file) => {
    const data = files.get(file);
    return { file, bytes: data.byteLength, digest: digest(data) };
  });
  const contents = {
    format: 1,
    product: 'Hoof and Yeet player',
    stamp,
    files: rows,
  };
  return pretty({ ...contents, digest: digest(pretty(contents)) });
}

// Never follow a path from a receipt. Walk the actual tree and identify
// unexpected files, aliases and even empty directories before a replacement.
function readTree(root, sub = '', files = new Map()) {
  const names = readdirSync(join(root, sub));
  assert.ok(names.length, 'Unowned or empty player directory');
  for (const name of names) {
    assert.ok(segment(name), 'Unsafe player filename');
    const relative = sub ? sub + '/' + name : name;
    const path = join(root, relative);
    const stat = lstatSync(path);
    if (stat.isDirectory()) readTree(root, relative, files);
    else {
      assert.ok(
        stat.isFile() && stat.nlink === 1,
        'Unsafe player file ' + relative,
      );
      files.set(relative, readFileSync(path));
    }
  }
  return files;
}

function owned(root, target) {
  assert.ok(directory(root), 'Missing player');
  const files = readTree(root);
  const existing = files.get(receiptName)?.toString('utf8');
  assert.ok(existing, 'Unowned player output');
  files.delete(receiptName);
  const { stamp } = JSON.parse(existing);
  assert.equal(location(stamp), target, 'Wrong player');
  assert.ok(
    existing === receipt(stamp, files),
    'Player files or receipt changed',
  );
  return existing;
}

/** Compare the exact installed tree with a new independent build. */
export function verifyPlayer(out, stamp, files) {
  const target = location(stamp);
  assert.ok(directory(out), 'Missing output');
  const actual = owned(join(out, target), target);
  assert.ok(actual === receipt(stamp, files), 'Player is stale or changed');
}

function populate(temp, files, proof) {
  mkdirSync(temp);
  for (const [file, data] of files) {
    const path = join(temp, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data, { flag: 'wx' });
  }
  writeFileSync(join(temp, receiptName), proof, { flag: 'wx' });
}

// A failure to rename the new package must leave the old game available.
// If the rollback itself fails, keep the backup in the locked staging folder.
function exchange(root, fresh, old, target, previous) {
  if (previous) renameSync(root, old);
  try {
    if (previous)
      assert.ok(
        previous === owned(old, target),
        'Player changed during staging',
      );
    renameSync(fresh, root);
  } catch (error) {
    if (previous) renameSync(old, root);
    throw error;
  }
}

/** Stage outside the game directory. Refuse unknown contents and concurrent writers. */
export function deliverPlayer(out, stamp, files) {
  const target = location(stamp);
  const proof = receipt(stamp, files);
  if (!directory(out)) mkdirSync(out);
  const root = join(out, target);
  const stage = join(out, '.' + target + '-stage');
  const fresh = join(stage, 'next');
  const old = join(stage, 'previous');
  mkdirSync(stage, { mode: 0o700 });
  let promoted = false;
  try {
    const previous = directory(root) ? owned(root, target) : undefined;
    populate(fresh, files, proof);
    assert.ok(owned(fresh, target) === proof, 'Staged player changed');
    exchange(root, fresh, old, target, previous);
    promoted = true;
  } finally {
    if (promoted || !directory(old))
      rmSync(stage, { force: true, recursive: true });
  }
}
