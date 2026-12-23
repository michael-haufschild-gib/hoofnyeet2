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
import { steamPlayer } from './steam/player.mjs';
import { stockMembers } from './archive.mjs';
import { depotLayout, runtimeLayout } from './layout.mjs';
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

/** Hash a complete edition. The Windows handoff also needs a mode-independent transfer list. */
export async function runtimeInventory(nodes, stage, transfer) {
  const tree = await runtimeFingerprint(
    nodes.runtime,
    stage && join(stage, 'runtime'),
    transfer?.runtime,
  );
  if (!nodes.depots.size) return { tree };
  const depots = await runtimeFingerprint(
    nodes.depots,
    stage && join(stage, 'depots'),
    transfer?.depots,
  );
  return { tree, depots };
}

function receipt(request, player, inventory) {
  const { target, electron, sha256 } = request;
  assert.match(player, /^[0-9a-f]{64}$/, 'Missing player digest');
  const contents = {
    format: 1,
    product: request.steam
      ? 'Hoof and Yeet private Steam rehearsal'
      : 'Hoof and Yeet private development runtime',
    target,
    electron,
    sha256,
    player,
    ...inventory,
  };
  return pretty({ ...contents, digest: digest(pretty(contents)) });
}

// Recompute from the directory itself. A receipt supplies no file paths or removal list.
async function owned(root, request, expected, members) {
  assert.ok(distributionFolder(root), 'Missing desktop package');
  const hasDepots = request.steam && distributionFolder(join(root, 'depots'));
  const allowed = hasDepots
    ? ['depots', 'receipt.json', 'runtime']
    : ['receipt.json', 'runtime'];
  assert.deepEqual(readdirSync(root).sort(), allowed);
  const text = receiptAt(root);
  if (expected !== undefined)
    assert.equal(text, expected, 'Stale desktop package');
  const actual = await runtimeInventory({
    runtime: inspectTree(join(root, 'runtime')),
    depots: hasDepots ? inspectTree(join(root, 'depots')) : new Map(),
  });
  if (hasDepots) assert.ok(actual.depots, 'Empty desktop depots');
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
    const proof = receipt(
      request,
      player,
      await runtimeInventory(nodes, stage),
    );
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
  const base = join(out, request.steam ? 'desktop-steam' : 'desktop-dev');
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
  const packs = request.steam
    ? await steamPlayer(files, target, request.config)
    : undefined;
  const nodes = {
    runtime: await runtimeLayout(request, members, files),
    depots: depotLayout(packs),
  };
  if (action === 'audit') {
    const expected = receipt(request, player, await runtimeInventory(nodes));
    assert.ok(checkedBase(out, base), 'Missing desktop output');
    await owned(root, request, expected, members);
    // The pinned archive members are still in memory. Hand off those exact bytes.
    return {
      runtime: nodes.runtime,
      depots: nodes.depots,
      parent: digest(expected),
    };
  }
  assert.equal(action, 'build');
  if (!checkedBase(out, base)) mkdirSync(base);
  await install(root, stage, request, nodes, player, members);
}
