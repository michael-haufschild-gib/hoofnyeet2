import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import {
  decodePackData,
  packCatalog,
  readPackManifest,
} from '../../../apps/desktop/main/pack-data.mjs';

import { compareText } from '../../portable/source.mjs';

async function directory(path) {
  if (!(await lstat(path)).isDirectory() || (await realpath(path)) !== path)
    throw new Error('Unsafe pack directory.');
  return (await readdir(path)).sort(compareText);
}

async function read(path) {
  const node = await lstat(path);
  if (
    !node.isFile() ||
    node.nlink !== 1 ||
    (node.mode & 0o111) !== 0 ||
    (await realpath(path)) !== path
  )
    throw new Error('Unsafe pack input.');
  return readFile(path);
}

function pin(data) {
  return {
    bytes: data.length,
    digest: createHash('sha256').update(data).digest('hex'),
  };
}

// Reject unlisted siblings as well as missing inputs. Never recurse into an
// unexpected directory or interpret an author-provided path as an output root.
async function exactTree(root, entries, paths) {
  const folders = new Set(paths.map((path) => path.split('/')[0]));
  const expected = ['pack.json', ...folders].sort(compareText);
  if (JSON.stringify(entries) !== JSON.stringify(expected))
    throw new Error('Unexpected pack contents.');
  const pending = new Set(paths);
  for (const folder of folders) {
    for (const file of await directory(join(root, folder)))
      if (!pending.delete(folder + '/' + file))
        throw new Error('Unexpected pack file.');
  }
  if (pending.size) throw new Error('Incomplete pack directory.');
}

async function bundle(root, id) {
  const entries = await directory(root);
  const data = await read(join(root, 'pack.json'));
  const row = readPackManifest(data);
  if (row.id !== id) throw new Error('Mismatched pack directory.');
  await exactTree(root, entries, row.files);
  const bytes = new Map([['pack.json', data]]);
  const files = [];
  for (const path of row.files) {
    const body = await read(join(root, path));
    files.push({ path, ...pin(body) });
    bytes.set(path, body);
  }
  return { row: { ...row, manifest: pin(data), files }, bytes };
}

function distribute(pack, bytes, output) {
  if (!pack.supported) throw new Error('Pack requires a newer game.');
  const depot = pack.delivery === 'depot';
  const files = depot ? new Map() : output.bundled;
  if (depot) output.depots.set(pack.appId, files);
  const prefix = (depot ? 'packs/' : 'app/packs/') + pack.id + '/';
  for (const file of [pack.manifest, ...pack.files]) {
    const body = bytes.get(file.path);
    decodePackData(pack, file, body);
    files.set(prefix + file.path, body);
  }
}

/**
 * Return the trusted catalog and exact bytes for each destination. Depot keys
 * are DLC App IDs, independent of the private SteamPipe depot mapping.
 */
export async function stagePacks(source, gameVersion, baseAppId) {
  const output = { catalog: [], bundled: new Map(), depots: new Map() };
  if (source === undefined) return output;
  if (typeof source !== 'string' || !isAbsolute(source))
    throw new Error('Expected an absolute private packs folder.');
  const names = await directory(source);
  if (!names.length) throw new Error('Empty private packs folder.');
  const inputs = new Map();
  for (const id of names) {
    const { row, bytes } = await bundle(join(source, id), id);
    output.catalog.push(row);
    inputs.set(id, bytes);
  }
  for (const pack of packCatalog(output.catalog, gameVersion, baseAppId))
    distribute(pack, inputs.get(pack.id), output);
  return output;
}
