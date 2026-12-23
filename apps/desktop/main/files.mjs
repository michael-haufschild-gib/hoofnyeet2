import { hash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';

const progress = 'hoof-and-yeet:fury';
const legacy = progress + ':v1';
const boot = 'kiln:boot';
const keyboard = progress + ':keyboard';
const sound = Symbol('private sound settings');
const files = new Map([
  [progress, 'progress.kv'],
  [legacy, 'legacy.kv'],
  [boot, 'boot.kv'],
  [keyboard, 'keyboard.kv'],
  [sound, 'sound.kv'],
]);
const validText = (value) => value === null || typeof value === 'string';
const validRevision = (n) => Number.isSafeInteger(n) && n > 0;

function identity(node) {
  return node.dev + ':' + node.ino;
}

async function directory(root) {
  const node = await lstat(root, { bigint: true });
  if (!node.isDirectory()) throw new Error('Unsafe profile directory.');
  return identity(node);
}

async function read(file, key, proof) {
  let handle;
  let node;
  try {
    node = await lstat(file, { bigint: true });
    if (!node.isFile() || node.nlink !== 1n)
      throw new Error('Expected a private save file.');
    handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  } catch (error) {
    if (error.code === 'ENOENT') return { key, revision: 0, text: null };
    throw error;
  }
  try {
    const actual = await handle.stat({ bigint: true });
    if (identity(node) !== identity(actual) || actual.nlink !== 1n)
      throw new Error('Expected a private save file.');
    const bytes = await handle.readFile();
    if (proof) proof.id = identity(node) + ':' + hash('sha256', bytes);
    return decode(key, bytes, proof);
  } finally {
    await handle.close();
  }
}

function damagedEnvelope(proof, envelope) {
  return proof && (envelope?.format === undefined || envelope.format === 1);
}

// Only content errors are recoverable. A private file must open, read and close safely.
function decode(key, bytes, proof) {
  let envelope;
  try {
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // Legacy browser text stays opaque and read-only.
    if (key === legacy) return { key, revision: 0, text: raw };
    envelope = JSON.parse(raw);
    const { format, revision, text } = envelope;
    if (format !== 1 || !validRevision(revision) || !validText(text))
      throw new Error('Unrecognized save envelope.');
    // The mirror needs a revision for openBoot's immediate write and the next bank.
    if (key === boot && (versionOf(text) !== 1 || !validRevision(revision + 2)))
      return unavailable(key);
    return { key, revision, text };
  } catch (error) {
    if (key !== boot && !damagedEnvelope(proof, envelope)) throw error;
    return unavailable(key);
  }
}

// Keep damaged records read-only. With no usable boot token the host counts no crash.
function unavailable(key) {
  return { key, revision: 0, text: null, blocked: true };
}

async function hydrate(file, key, proof) {
  try {
    return await read(file, key, proof);
  } catch (error) {
    if (key !== keyboard && key !== sound) throw error;
    return unavailable(key);
  }
}

async function replace(file, { revision, text }) {
  // One writer per profile. Never move the last complete file away before swapping.
  const temp = file + '.' + randomUUID() + '.next';
  const handle = await open(temp, 'wx', 0o600);
  try {
    try {
      await handle.writeFile(JSON.stringify({ format: 1, revision, text }));
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, file);
  } catch (error) {
    await unlink(temp).catch((reason) => {
      if (reason.code !== 'ENOENT') throw reason;
    });
    throw error;
  }
}

function validJob(job) {
  return (
    job &&
    files.has(job.key) &&
    job.key !== legacy &&
    validRevision(job.revision) &&
    validText(job.text)
  );
}

// A restored save may have a smaller revision or reuse the same one.
function changed(previous, current) {
  return (
    previous?.blocked ||
    current.blocked ||
    (previous?.revision ?? 0) !== current.revision ||
    (previous?.text ?? null) !== current.text
  );
}

// The renderer owns schema parsing and migration. The file service can
// independently refuse malformed envelopes and schema downgrades.
function versionOf(text) {
  if (text === null) return 0;
  const envelope = JSON.parse(text);
  if (
    !validRevision(envelope?.version) ||
    !Object.hasOwn(envelope, 'data') ||
    typeof envelope.data !== 'object' ||
    envelope.data === null ||
    Array.isArray(envelope.data)
  )
    throw new Error('Unrecognized progress.');
  return envelope.version;
}

function mayWrite(job, old) {
  if (job.key === progress && old.text === null && old.revision > 0)
    return false;
  const current = versionOf(old.text);
  if (job.text === null) return job.key === keyboard;
  return versionOf(job.text) >= current;
}

async function store(root, job, known) {
  if (!validJob(job)) return 'blocked';
  const file = join(root, files.get(job.key));
  if (!(await lstat(root)).isDirectory()) return 'blocked';
  const old = await read(file, job.key);
  if (changed(known.get(job.key), old) || !mayWrite(job, old)) return 'blocked';
  if (old.revision >= job.revision)
    return old.revision === job.revision && old.text === job.text
      ? 'ok'
      : 'blocked';
  if (old.revision) await replace(file + '.previous', old);
  await replace(file, job);
  known.set(job.key, job);
  return 'ok';
}

async function acknowledge(root, job, known) {
  const revision = validJob(job) ? job.revision : 0;
  try {
    return { revision, status: await store(root, job, known) };
  } catch (error) {
    const status = ['ENOSPC', 'EDQUOT'].includes(error.code)
      ? 'quota'
      : 'blocked';
    return { revision, status };
  }
}

class DamagedDesktopCampaign extends Error {}

/** Return null only for damaged bytes. Permission errors, links and future formats still abort. */
export async function openDesktopRecords(files) {
  try {
    return await files.load();
  } catch (error) {
    if (error instanceof DamagedDesktopCampaign) return null;
    throw error;
  }
}

async function previousCopy(root, proof, known) {
  const file = join(root, files.get(progress));
  if (!proof?.id || proof.root !== (await directory(root)))
    throw new Error('Campaign folder changed.');
  const now = {};
  const prior = {};
  const current = await read(file, progress, now);
  const backup = await read(file + '.previous', progress, prior);
  if (
    proof.id !== now.id ||
    (proof.previous && proof.previous !== prior.id) ||
    proof.root !== (await directory(root))
  )
    throw new Error('Checkpoint changed.');
  if (!backup.text || (current.revision && backup.revision >= current.revision))
    throw new Error('No older checkpoint.');
  proof.previous = prior.id;
  // Never teach the writer an older revision or replay the broken game's boot token.
  const copy = new Map(known);
  copy.set(progress, backup);
  copy.set(boot, { key: boot, revision: 0, text: null });
  return [...copy.values()];
}

async function openFiles(root, withSound, known, state) {
  state.proof = undefined;
  const proof = { root: await directory(root) };
  const snapshot = await Promise.all(
    [...files]
      .filter(([key]) => withSound || key !== sound)
      .map(([key, name]) =>
        hydrate(join(root, name), key, key === progress ? proof : undefined),
      ),
  );
  for (const entry of snapshot) known.set(entry.key, entry);
  state.proof = proof;
  const current = known.get(progress);
  if (current.blocked)
    throw new DamagedDesktopCampaign('Unrecognized save envelope.');
  if (current.revision && current.text === null) current.blocked = true;
  return snapshot;
}

async function inspectPrevious(root, known, state, tail) {
  const { proof } = state;
  if (state.closed || !proof) throw new Error('Profile unavailable.');
  proof.protected = true;
  await tail;
  const rows = await previousCopy(root, proof, known);
  if (state.closed || state.proof !== proof)
    throw new Error('Profile unavailable.');
  return rows;
}

/** Profile directory selected exclusively in main. A filename never crosses the bridge. */
export function localFiles(root, { withSound = false } = {}) {
  const known = new Map();
  let tail = Promise.resolve();
  const state = { closed: false };
  const load = () => tail.then(() => openFiles(root, withSound, known, state));
  const previous = () => inspectPrevious(root, known, state, tail);
  const commit = (job) => {
    if (
      state.closed ||
      state.proof?.protected ||
      (!withSound && job?.key === sound)
    )
      return Promise.resolve({
        revision: validJob(job) ? job.revision : 0,
        status: 'blocked',
      });
    const result = tail.then(() => acknowledge(root, job, known));
    tail = result.then(() => undefined);
    return result;
  };
  // Seal the queue before awaiting it. Renderer teardown may still send IPC.
  const close = () => {
    state.closed = true;
    return tail;
  };
  if (!withSound) return { load, previous, commit, close };
  // A device-only write must still verify the campaign it was based on.
  const unchanged = async (key) => {
    const prior = known.get(key);
    return Boolean(
      prior &&
      (await lstat(root)).isDirectory() &&
      !changed(prior, await read(join(root, files.get(key)), key)),
    );
  };
  return { load, previous, commit, close, sound, unchanged };
}
