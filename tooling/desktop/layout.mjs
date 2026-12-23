import assert from 'node:assert/strict';

const dir = { kind: 'dir', mode: 0o755 };
const contents = 'Electron.app/Contents/';
const frameworks = contents + 'Frameworks/';
const safe = /^[-\w.@+ ()]+$/;
const device = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i;

// Check names before writing anything, including aliases on case-insensitive volumes.
function insert(nodes, names, name, node) {
  let path = '';
  for (const part of name.split('/')) {
    assert.ok(
      safe.test(part) && !/[. ]$/.test(part) && !device.test(part),
      'Invalid distribution path ' + name,
    );
    path += (path ? '/' : '') + part;
    const lower = path.toLowerCase();
    const existing = names.get(lower);
    assert.ok(
      !existing || existing === path,
      'Aliased distribution path ' + path,
    );
    names.set(lower, path);
    const value = path === name ? node : dir;
    const prior = nodes.get(path);
    assert.ok(
      !prior || (prior === dir && value === dir),
      'Conflicting path ' + path,
    );
    nodes.set(path, value);
  }
}

/** A separate depot installs beside the executable or .app. Never add its files to the base game. */
export function depotLayout(packs) {
  const nodes = new Map();
  const names = new Map();
  if (packs)
    for (const [id, files] of packs) {
      assert.ok(
        Number.isInteger(id) && id > 0 && id <= 0xffffffff && files.size > 0,
        'Invalid content depot',
      );
      for (const [path, bytes] of files) {
        assert.ok(
          path.startsWith('packs/') && Buffer.isBuffer(bytes),
          'Unrecognized content depot member',
        );
        insert(nodes, names, id + '/' + path, {
          kind: 'file',
          mode: 0o644,
          chunks: () => [bytes],
        });
      }
    }
  return nodes;
}

async function shortText(item) {
  assert.ok(item.size < 512, 'Invalid link or version length');
  const parts = [];
  for await (const part of item.chunks()) parts.push(part);
  return Buffer.concat(parts).toString('latin1');
}

async function stockNode(item, windows) {
  const type = item.mode & 0o170000;
  if (item.name.endsWith('/')) {
    assert.equal(item.size, 0, 'Directory with file data');
    return dir;
  }
  if (type === 0o120000) {
    assert.ok(
      !windows && item.name.startsWith(frameworks),
      'Link outside macOS frameworks',
    );
    const link = await shortText(item);
    assert.match(
      link,
      /^(?:A|Versions\/Current\/[\w ]+)$/,
      'Invalid framework link',
    );
    return { kind: 'link', link };
  }
  assert.ok(type === 0 || type === 0o100000, 'Invalid archive file type');
  const executable = (item.mode & 0o111) !== 0 || item.name.endsWith('.exe');
  return {
    kind: 'file',
    mode: executable ? 0o755 : 0o644,
    chunks: item.chunks,
  };
}

function requireFiles(nodes, files) {
  for (const path of files)
    assert.equal(
      nodes.get(path)?.kind,
      'file',
      'Missing embedded file ' + path,
    );
}

/** Resolve the standard Electron resources/app layout, including empty locales and framework links. */
export async function runtimeLayout(request, members, player) {
  const windows = request.target === 'win32-x64';
  const resources = windows ? 'resources/' : contents + 'Resources/';
  const nodes = new Map();
  const names = new Map();
  const paths = new Set();
  for (const item of members) {
    const name = item.name.replace(/\/$/, '');
    assert.ok(!paths.has(name), 'Duplicate ZIP entry ' + name);
    paths.add(name);
    if (name === 'version')
      assert.equal(
        (await shortText(item)).trim(),
        request.electron,
        'Wrong Electron version',
      );
    insert(nodes, names, name, await stockNode(item, windows));
  }
  const demo = resources + 'default_app.asar';
  requireFiles(nodes, ['LICENSE', 'LICENSES.chromium.html', 'version', demo]);
  requireFiles(
    nodes,
    windows
      ? ['electron.exe', 'resources.pak', 'locales/en-US.pak']
      : [contents + 'Info.plist', contents + 'MacOS/Electron'],
  );
  nodes.delete(demo);
  for (const path of ['app', 'app.asar', 'app.asar.unpacked'])
    assert.ok(
      !names.has((resources + path).toLowerCase()),
      'Unexpected preinstalled app',
    );
  requireFilesForPlayer(player, request.electron);
  for (const [path, bytes] of player)
    insert(nodes, names, resources + path, {
      kind: 'file',
      mode: 0o644,
      chunks: () => [bytes],
    });
  return nodes;
}

function requireFilesForPlayer(player, version) {
  const config = JSON.parse(player.get('app/package.json').toString('utf8'));
  assert.equal(
    config.engines.electron,
    version,
    'Player targets a different Electron',
  );
  assert.equal(config.main, 'index.mjs', 'Unexpected launcher');
  for (const path of [
    'index.mjs',
    'preload.cjs',
    'player.json',
    'player/index.html',
  ])
    assert.ok(player.has('app/' + path), 'Incomplete player ' + path);
}
