import assert from 'node:assert/strict';
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { verifyPlayer } from '../build/delivery.mjs';
import { digest, pretty } from '../portable/identity.mjs';
import { stockMembers } from './archive.mjs';
import { runtimeLayout } from './layout.mjs';
import { checkUniversalSlices, universalMembers } from './universal.mjs';
import {
  distributionFolder,
  inspectTree,
  runtimeFingerprint,
} from './tree.mjs';

function receiptAt(root) {
  const file = join(root, 'receipt.json');
  const stat = lstatSync(file);
  assert.ok(stat.isFile() && stat.nlink === 1, 'Unsafe receipt');
  return readFileSync(file, 'utf8');
}

function checkedBase(out, base) {
  assert.ok(distributionFolder(out), 'Missing output directory');
  return distributionFolder(base);
}

async function checkedPlayer(out, request, verify) {
  const desktop = join(out, 'desktop');
  assert.ok(distributionFolder(desktop), 'Build the desktop player first');
  const before = receiptAt(desktop);
  await verify();
  const { stamp } = JSON.parse(before);
  assert.equal(stamp.electron, request.electron, 'Incorrect player engine');
  const files = new Map();
  const app = join(desktop, 'app');
  for (const [name, entry] of inspectTree(app)) {
    if (entry.kind === 'dir') continue;
    assert.equal(entry.kind, 'file', 'Linked source player file');
    files.set('app/' + name, readFileSync(join(app, name)));
  }
  verifyPlayer(out, stamp, files);
  assert.ok(before === receiptAt(desktop), 'Player changed during audit');
  return { files, player: digest(before) };
}

function receipt(request, player, tree) {
  const { target, electron, sha256 } = request;
  assert.match(player, /^[0-9a-f]{64}$/, 'Missing player digest');
  const contents = {
    format: 1,
    product: 'Hoof and Yeet private development runtime',
    target,
    electron,
    sha256,
    player,
    tree,
  };
  return pretty({ ...contents, digest: digest(pretty(contents)) });
}

// Recompute from the directory itself. A receipt supplies no file paths or removal list.
async function owned(root, request, expected, members) {
  assert.ok(distributionFolder(root), 'Missing desktop package');
  assert.deepEqual(readdirSync(root).sort(), ['receipt.json', 'runtime']);
  const text = receiptAt(root);
  if (expected !== undefined)
    assert.equal(text, expected, 'Stale desktop package');
  const actual = await runtimeFingerprint(inspectTree(join(root, 'runtime')));
  assert.equal(
    text,
    receipt(request, JSON.parse(text).player, actual),
    'Modified desktop package',
  );
  if (members && request.target === 'darwin-universal')
    await checkUniversalSlices(join(root, 'runtime'), members);
  return text;
}

async function clean(root, stage, request, out, base) {
  const before = await owned(root, request);
  const retiring = join(stage, 'owned');
  assert.ok(checkedBase(out, base), 'Missing desktop output');
  mkdirSync(stage, { mode: 0o700 });
  try {
    renameSync(root, retiring);
    try {
      await owned(retiring, request, before);
    } catch (error) {
      if (!distributionFolder(root)) renameSync(retiring, root);
      throw error;
    }
    rmSync(retiring, { recursive: true });
  } finally {
    if (!distributionFolder(retiring)) rmdirSync(stage);
  }
}

async function install(root, stage, request, nodes, player, members) {
  assert.ok(
    !distributionFolder(root),
    'Output exists. Audit or clean this target first.',
  );
  mkdirSync(stage, { mode: 0o700 });
  let transferred = false;
  try {
    const tree = await runtimeFingerprint(nodes, join(stage, 'runtime'));
    const proof = receipt(request, player, tree);
    writeFileSync(join(stage, 'receipt.json'), proof, { flag: 'wx' });
    await owned(stage, request, proof, members);
    assert.ok(!distributionFolder(root), 'Destination occupied during staging');
    renameSync(stage, root);
    transferred = true;
  } finally {
    if (!transferred) rmSync(stage, { recursive: true });
  }
}

/** Stage a single pinned runtime. A clean remains possible after the player or ZIP has moved. */
export async function stageRuntime(out, request, verify) {
  const { action, target } = request;
  assert.match(
    target,
    /^(?:darwin-arm64|darwin-x64|darwin-universal|win32-x64)$/,
  );
  const base = join(out, 'desktop-dev');
  const root = join(base, target);
  const stage = join(base, '.' + target + '-stage');
  if (checkedBase(out, base))
    assert.ok(!distributionFolder(stage), 'Desktop staging in progress');
  if (action === 'clean') return clean(root, stage, request, out, base);
  if (action === 'build')
    assert.ok(
      !distributionFolder(root),
      'Output exists. Audit or clean this target first.',
    );
  const members =
    target === 'darwin-universal'
      ? await universalMembers(request)
      : stockMembers(request);
  const { player, files } = await checkedPlayer(out, request, verify);
  const nodes = await runtimeLayout(request, members, files);
  if (action === 'audit') {
    const expected = receipt(request, player, await runtimeFingerprint(nodes));
    assert.ok(checkedBase(out, base), 'Missing desktop output');
    await owned(root, request, expected, members);
    return;
  }
  assert.equal(action, 'build');
  if (!checkedBase(out, base)) mkdirSync(base);
  await install(root, stage, request, nodes, player, members);
}
