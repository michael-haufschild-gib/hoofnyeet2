import { lstat, mkdir, realpath } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { localFiles } from './files.mjs';
import { exactPackFields } from './pack-data.mjs';

// Use the same atomic progress slot in a private directory per pack.
const key = 'hoof-and-yeet:fury';
const version = 1;
const base = Object.freeze({ id: 'base' });
const blocked = Object.freeze({ status: 'blocked' });

async function directory(path) {
  if (!(await lstat(path)).isDirectory() || (await realpath(path)) !== path)
    throw new Error('Unsafe pack profile.');
}

async function folder(profile, id) {
  await directory(profile);
  let path = profile;
  for (const name of ['.packs', id]) {
    path = join(path, name);
    try {
      await mkdir(path, { mode: 0o700 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    await directory(path);
  }
  return path;
}

function allows(pack, section, id) {
  return pack.files.some(
    (file) =>
      file.path.startsWith(section + '/') && pack.id + ':' + file.name === id,
  );
}

// Only durable, namespaced selections and completed level IDs cross this boundary.
function selection(pack, data) {
  if (!exactPackFields(data, ['completed', 'art', 'music']))
    throw new Error('Invalid pack progress.');
  const { completed, art, music } = data;
  if (
    !Array.isArray(completed) ||
    completed.length > pack.files.length ||
    new Set(completed).size !== completed.length
  )
    throw new Error('Invalid pack completions.');
  for (const id of completed)
    if (!allows(pack, 'levels', id)) throw new Error('Unknown pack level.');
  if (art !== null && !allows(pack, 'art', art))
    throw new Error('Unknown pack art.');
  if (music !== null && !allows(pack, 'audio', music))
    throw new Error('Unknown pack music.');
  return { completed: [...completed], art, music };
}

function decode(pack, owner, slot) {
  if (slot.revision === 0) return { completed: [], art: null, music: null };
  const envelope = JSON.parse(slot.text);
  if (
    !exactPackFields(envelope, ['version', 'data']) ||
    envelope.version !== version
  )
    throw new Error('Unrecognized pack save.');
  const { data } = envelope;
  if (
    !exactPackFields(data, ['owner', 'id', 'appId', 'release', 'progress']) ||
    data.owner !== owner ||
    data.id !== pack.id ||
    data.appId !== pack.appId
  )
    throw new Error('Wrong pack or account.');
  if (
    !Number.isSafeInteger(data.release) ||
    data.release < 1 ||
    data.release > pack.version
  )
    throw new Error('Unsupported pack release.');
  return selection(pack, data.progress);
}

function encode(pack, owner, progress) {
  const { id, appId, version: release } = pack;
  return JSON.stringify({
    version,
    data: { owner, id, appId, release, progress },
  });
}

async function openPack(store, pack, permit) {
  const { owner, profile, slots } = store;
  const { id } = pack;
  const prior = slots.get(id);
  slots.delete(id);
  await prior?.files.close();
  if (!(await permit.ready())) return base;
  const files = localFiles(await folder(profile, id));
  try {
    const slot = (await files.load()).find((entry) => entry.key === key);
    if (!permit.live()) return base;
    const data = decode(pack, owner, slot);
    const completed = [...data.completed];
    slots.set(id, { files, permit, revision: slot.revision, completed });
    return { id, revision: slot.revision, version, data };
  } finally {
    if (!slots.has(id)) await files.close();
  }
}

async function savePack(store, pack, slot, expected, data) {
  if (store.slots.get(pack.id) !== slot || slot.revision !== expected)
    return blocked;
  if (slot.completed.some((id) => !data.completed.includes(id))) return blocked;
  if (!(await slot.permit.ready())) return blocked;
  await folder(store.profile, pack.id);
  if (!slot.permit.live()) return blocked;
  const revision = slot.revision + 1;
  const text = encode(pack, store.owner, data);
  const result = await slot.files.commit({ key, revision, text });
  if (result.status === 'ok') {
    slot.revision = revision;
    slot.completed = data.completed;
  }
  return slot.permit.live() ? result : blocked;
}

/**
 * Private pack snapshots use the catalog at launch. A successful read grants
 * writes only to that revision in the same installation and account.
 */
export function desktopPackProgress(profile, owner, packs, authorize) {
  const known = new Map(packs.map((pack) => [pack.id, pack]));
  const store = { owner, profile, slots: new Map() };
  let closed = false;
  let tail = Promise.resolve();

  // Serialize reads with saves so hydration cannot replace the file guard mid-write.
  function enqueue(operation, failure) {
    const result = tail.then(operation).catch(() => failure);
    tail = result.then(() => undefined);
    return result;
  }

  function read(id) {
    const pack = known.get(id);
    if (
      closed ||
      !pack ||
      !owner ||
      typeof profile !== 'string' ||
      !isAbsolute(profile)
    )
      return Promise.resolve(base);
    const permit = authorize(pack);
    return enqueue(() => openPack(store, pack, permit), base);
  }

  function save(id, expected, data) {
    const pack = known.get(id);
    const slot = store.slots.get(id);
    if (closed || !pack || !slot) return Promise.resolve(blocked);
    try {
      const checked = selection(pack, data);
      return enqueue(
        () => savePack(store, pack, slot, expected, checked),
        blocked,
      );
    } catch {
      return Promise.resolve(blocked);
    }
  }

  async function close() {
    closed = true;
    await tail;
    for (const slot of store.slots.values()) await slot.files.close();
    store.slots.clear();
  }

  return { read, save, close };
}
