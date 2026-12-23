import assert from 'node:assert/strict';
import {
  decodePackData,
  packCatalog,
} from '../../../apps/desktop/main/pack-data.mjs';
import { runtimeFingerprint } from '../../desktop/tree.mjs';
import { digest } from '../../portable/identity.mjs';
import { compareText } from '../../portable/source.mjs';
import { recordDigest, requireEvidence } from './evidence.mjs';

// Independently derived from the SRI-pinned files selected by storeModules.
// Include the full app/ path so a dispatcher for a different CPU fails too.
const bindings = {
  'win32-x64': [
    56,
    '85bf681f0aa5e2ce0a4cdf34c75861c6f97de6ce0f3f3d1fd7bab4dd46474d56',
  ],
  'darwin-universal': [
    60,
    '3d5b19ba5aba8169b1d37acce73a357f9544a7134f125042f088fb47ce58eeca',
  ],
};

function take(files, path) {
  const read = files.get(path);
  assert.ok(files.delete(path));
  return read();
}

function launcher(files, original, windows) {
  const raw = take(files, 'package.json');
  const { version, steam } = JSON.parse(raw);
  const { appId, overlay, packs } = steam;
  assert.match(version, /^\d{1,9}\.\d{1,9}\.\d{1,9}$/);
  assert.notEqual(version, '0.0.0');
  assert.ok(Number.isInteger(appId) && appId > 0 && appId <= 0xffff_ffff);
  assert.notEqual(appId, 480);
  const modes = windows ? ['composition', 'legacy', 'native'] : ['native'];
  assert.ok(modes.includes(overlay));
  const expected = {
    ...JSON.parse(original),
    version,
    steam: { appId, overlay, packs },
  };
  requireEvidence(digest(raw), recordDigest(expected), 'stale-steam-launcher');
  return { version, catalog: packCatalog(packs, version, appId) };
}

function bindingDigest(files, target) {
  const rows = [];
  for (const path of files.keys()) {
    if (path.startsWith('steam/node_modules/'))
      rows.push(['app/' + path, digest(take(files, path))]);
  }
  rows.sort(([a], [b]) => compareText(a, b));
  const binding = recordDigest(rows);
  requireEvidence(
    [rows.length, binding],
    bindings[target],
    'stale-steam-binding',
  );
  return binding;
}

function libraryDigest(files, windows) {
  const name = windows ? 'win64/steam_api64.dll' : 'osx/libsteam_api.dylib';
  const data = take(files, 'steam/sdk/redistributable_bin/' + name);
  assert.ok(
    data.length >= (windows ? 128 : 48) && data.length <= 8 * 1024 * 1024,
  );
  if (windows) assert.equal(data.readUInt16LE(0), 0x5a4d);
  else assert.equal(data.readUInt32BE(0), 0xcafebabe);
  return digest(data);
}

function reviewPackFiles(pack, files, folder) {
  for (const file of [pack.manifest, ...pack.files]) {
    const bytes = take(files, folder + file.path);
    requireEvidence(bytes.length, file.bytes, 'stale-steam-content');
    requireEvidence(digest(bytes), file.digest, 'stale-steam-content');
    decodePackData(pack, file, bytes);
  }
}

/** Validate every declared payload at its scheduled destination. No optional files may remain. */
export function reviewSteamPacks(catalog, files, depots) {
  let separate = 0;
  for (const pack of catalog) {
    assert.ok(pack.supported);
    const depot = pack.delivery === 'depot';
    if (depot) {
      assert.ok(depots);
      separate++;
    }
    const folder = (depot ? pack.appId + '/' : '') + 'packs/' + pack.id + '/';
    reviewPackFiles(pack, depot ? depots.files : files, folder);
  }
  assert.equal(files.size, 0);
  assert.equal(Boolean(depots), separate > 0);
  if (depots) assert.equal(depots.files.size, 0);
  return { bundled: catalog.length - separate, separate };
}

/** Compare all remaining runtime bytes against an observed wrapper of this same player. */
export async function reviewSteamSibling(
  { tree, prefix, proof },
  original,
  stock,
) {
  if (stock.status !== 'observed' || stock.player !== proof.player)
    return 'not-compared';
  const app = prefix + 'app/';
  const base = new Map(tree);
  for (const name of base.keys())
    if (
      name.startsWith(app) &&
      /^(?:steam|packs)(?:\/|$)/.test(name.slice(app.length))
    )
      base.delete(name);
  base.set(app + 'package.json', {
    kind: 'file',
    mode: 0o644,
    chunks: () => [original],
  });
  const normalized = await runtimeFingerprint(base);
  requireEvidence(normalized.digest, stock.runtime, 'stale-stock-runtime');
  return 'matched';
}

/** Private rehearsal evidence. Only hashes, counts and a numeric version leave this boundary. */
export async function steamInventory(stage, original, files, stock) {
  const { target } = stage.proof;
  const windows = target === 'win32-x64';
  const { version, catalog } = launcher(files, original, windows);
  const binding = bindingDigest(files, target);
  const sdk = libraryDigest(files, windows);
  const packs = reviewSteamPacks(catalog, files, stage.depots);
  return {
    version,
    binding,
    sdk,
    ...packs,
    ...(stage.depots && { depots: stage.depots.proof.digest }),
    sibling: await reviewSteamSibling(stage, original, stock),
  };
}
