import assert from 'node:assert/strict';
import {
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { desktopLauncherFiles, LAUNCHER_ART } from '../build/launcher.mjs';
import { digest, pretty } from '../portable/identity.mjs';
import { repo } from '../portable/source.mjs';
import { version as reseditVersion } from 'resedit';
import { windowsLauncher } from './windows.mjs';
import { macIdentity } from './macos.mjs';
import { runtimeInventory } from './stage.mjs';
import { distributionFolder, inspectTree } from './tree.mjs';

function words(value, count) {
  assert.ok(
    typeof value === 'string' && value.length <= 17,
    'Use numeric version components',
  );
  const parts = value.split('.');
  assert.equal(parts.length, count, 'Unexpected version or build number');
  return parts.map((part) => {
    assert.ok(
      /^(0|[1-9][0-9]{0,4})$/.test(part) && Number(part) <= 65535,
      'Invalid version component',
    );
    return Number(part);
  });
}

function validate(owner, windows) {
  const fields = windows
    ? ['build', 'company', 'copyright', 'version']
    : ['build', 'bundleId', 'version'];
  assert.deepEqual(
    Object.keys(owner).sort(),
    fields,
    'Unexpected desktop identity fields',
  );
  words(owner.version, 3);
  assert.notEqual(owner.version, '0.0.0', 'Supply a game release version');
  if (windows) {
    assert.ok(words(owner.build, 1)[0] > 0, 'Supply a positive build');
    for (const field of [owner.company, owner.copyright])
      assert.ok(
        typeof field === 'string' &&
          field.trim() === field &&
          field.length > 0 &&
          field.length <= 250 &&
          !/\p{Cc}/u.test(field),
        'Supply the rights holder and copyright',
      );
  } else {
    const { bundleId, build } = owner;
    assert.ok(
      typeof build === 'string' && /^[1-9][0-9]*(?:\.[0-9]+){0,2}$/.test(build),
      'Supply a numeric bundle build',
    );
    assert.ok(
      typeof bundleId === 'string' &&
        bundleId.length <= 248 &&
        /^[A-Za-z][A-Za-z0-9-]*(?:\.[A-Za-z0-9][A-Za-z0-9-]*)+$/.test(
          bundleId,
        ) &&
        !/^(?:com\.github\.electron(?:\.|$)|[a-z]+\.example(?:\.|$))/i.test(
          bundleId,
        ),
      'Supply an approved bundle ID',
    );
  }
}

function privateIdentity(path, windows) {
  assert.ok(
    path && isAbsolute(path),
    'Set FURY_DESKTOP_IDENTITY to a private identity file',
  );
  const base = realpathSync(dirname(path));
  const rel = relative(realpathSync(repo), base);
  assert.ok(
    rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel),
    'Use an identity folder outside this checkout',
  );
  const stat = lstatSync(path);
  assert.ok(
    stat.isFile() && stat.nlink === 1 && stat.size <= 8192,
    'Unsafe identity file',
  );
  const owner = JSON.parse(readFileSync(path, 'utf8'));
  validate(owner, windows);
  return { owner, base };
}

async function contents(runtime, path) {
  const file = runtime.get(path);
  assert.equal(file?.kind, 'file', 'Missing ' + path);
  const pieces = [];
  for await (const part of file.chunks()) pieces.push(part);
  return Buffer.concat(pieces);
}

async function versionedPlayer(request, stock, version) {
  const nodes = new Map(stock);
  const path =
    (request.target === 'win32-x64'
      ? 'resources/'
      : 'Electron.app/Contents/Resources/') + 'app/package.json';
  const pkg = JSON.parse((await contents(nodes, path)).toString('utf8'));
  assert.equal(pkg.productName, 'Hoof and Yeet', 'Unexpected player name');
  if (request.steam)
    assert.equal(pkg.version, version, 'Steam version must match the handoff');
  else {
    assert.equal(pkg.version, '0.0.0', 'Unexpected development version');
    const bytes = Buffer.from(pretty({ ...pkg, version }));
    nodes.set(path, {
      kind: 'file',
      mode: nodes.get(path).mode,
      chunks: () => [bytes],
    });
  }
  return nodes;
}

function pairedExecutables(nodes) {
  for (const suffix of ['.exe', '_wer.dll']) {
    const from = 'electron' + suffix;
    const to = 'HoofAndYeet' + suffix;
    assert.equal(nodes.get(from)?.kind, 'file', 'Missing ' + from);
    for (const path of nodes.keys())
      assert.notEqual(
        path.toLowerCase(),
        to.toLowerCase(),
        'Ambiguous launcher name',
      );
    nodes.set(to, nodes.get(from));
    nodes.delete(from);
  }
}

async function prepare(request, stock, owner) {
  const runtime = await versionedPlayer(request, stock.runtime, owner.version);
  const { depots } = stock;
  const launcher = readFileSync(join(repo, LAUNCHER_ART));
  const icons = await desktopLauncherFiles(launcher);
  if (request.target === 'win32-x64') {
    pairedExecutables(runtime);
    const icon = 'resources/app/buttercup.ico';
    const ico = await contents(runtime, icon);
    assert.equal(
      digest(ico),
      digest(icons.get('app/buttercup.ico')),
      'Launcher and installed icon disagree',
    );
    const name = 'HoofAndYeet.exe';
    const original = await contents(runtime, name);
    const resources = {
      icon,
      iconSha256: digest(ico),
      sourceSha256: digest(launcher),
      stockSha256: digest(original),
      tool: 'resedit@' + reseditVersion,
      ProductName: 'Hoof and Yeet',
      FileDescription: 'Hoof and Yeet',
      InternalName: 'HoofAndYeet',
      OriginalFilename: 'HoofAndYeet.exe',
      CompanyName: owner.company,
      LegalCopyright: owner.copyright,
      version: owner.version + '.' + owner.build,
    };
    const bytes = windowsLauncher(original, ico, resources);
    runtime.set(name, {
      kind: 'file',
      mode: runtime.get(name).mode,
      chunks: () => [bytes],
    });
    return {
      nodes: { runtime, depots },
      resources,
      next: 'Check Explorer, Windows startup and the matching crash helper before signing.',
    };
  }
  for (const [file, image] of icons)
    assert.equal(
      digest(
        await contents(runtime, 'Electron.app/Contents/Resources/' + file),
      ),
      digest(image),
      'Launcher and installed icons disagree',
    );
  return {
    nodes: { runtime: await macIdentity(runtime, owner, launcher), depots },
    next: 'Review metadata, sign, verify and notarize the Mac bundle.',
  };
}

async function compare(root, nodes, stamp) {
  assert.ok(distributionFolder(root), 'Missing identity handoff');
  const depots = nodes.depots.size > 0;
  assert.deepEqual(
    readdirSync(root).sort(),
    depots
      ? ['depots', 'handoff.json', 'runtime']
      : ['handoff.json', 'runtime'],
  );
  const proof = join(root, 'handoff.json');
  const stat = lstatSync(proof);
  assert.ok(stat.isFile() && stat.nlink === 1, 'Unsafe identity receipt');
  assert.equal(
    digest(readFileSync(proof)),
    digest(pretty(stamp)),
    'Identity or parent changed',
  );
  const written = await runtimeInventory({
    runtime: inspectTree(join(root, 'runtime')),
    depots: depots ? inspectTree(join(root, 'depots')) : new Map(),
  });
  assert.deepEqual(written, stamp.inventory, 'Handoff contents changed');
}

async function completeHandoff(root, stage, nodes, stamp) {
  const bytes = pretty(stamp);
  if (stage) writeFileSync(join(stage, 'handoff.json'), bytes, { flag: 'wx' });
  await compare(stage ?? root, nodes, stamp);
  if (stage) {
    assert.ok(!distributionFolder(root), 'Handoff became occupied');
    renameSync(stage, root);
  }
  return { next: stamp.next, digest: digest(bytes) };
}

/** Prepare or recheck a distinct, unsigned release handoff from the validated private tree. */
export async function desktopHandoff(request, stock, path, action) {
  assert.ok(
    action === 'handoff' || action === 'check-handoff',
    'Unknown handoff action',
  );
  const { target } = request;
  assert.ok(
    ['win32-x64', 'darwin-universal'].includes(target),
    'Expected a store architecture',
  );
  assert.match(stock.parent, /^[0-9a-f]{64}$/, 'Missing audited source');
  const windows = target === 'win32-x64';
  const { owner, base } = privateIdentity(path, windows);
  const edition = request.steam ? 'steam' : 'offline';
  const root = join(base, edition + '-' + target);
  const create = action === 'handoff';
  if (create) assert.ok(!distributionFolder(root), 'Handoff already exists');
  const { nodes, resources, next } = await prepare(request, stock, owner);
  const transfer = windows ? { runtime: [], depots: [] } : undefined;
  const stage = create ? mkdtempSync(join(base, '.hoof-pre-sign-')) : undefined;
  try {
    const inventory = await runtimeInventory(nodes, stage, transfer);
    const stamp = {
      format: 1,
      stage: 'pre-sign',
      edition,
      target,
      parent: stock.parent,
      owner,
      inventory,
      resources,
      transfer,
      next,
    };
    return await completeHandoff(root, stage, nodes, stamp);
  } catch (error) {
    if (stage) rmSync(stage, { recursive: true });
    throw error;
  }
}
