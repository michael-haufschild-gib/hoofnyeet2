import { randomUUID } from 'node:crypto';
import { lstat, open, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';

const progress = 'hoof-and-yeet:fury';
const legacy = progress + ':v1';
const keyboard = progress + ':keyboard';
const files = new Map([
  [progress, 'progress.kv'],
  [legacy, 'legacy.kv'],
  ['kiln:boot', 'boot.kv'],
  [keyboard, 'keyboard.kv'],
]);
const validText = (value) => value === null || typeof value === 'string';
const validRevision = (n) => Number.isSafeInteger(n) && n > 0;

async function read(file, key) {
  let handle;
  try {
    const node = await lstat(file);
    if (!node.isFile() || node.nlink !== 1)
      throw new Error('Expected a private save file.');
    handle = await open(file, 'r');
  } catch (error) {
    if (error.code === 'ENOENT') return { key, revision: 0, text: null };
    throw error;
  }
  try {
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(
      await handle.readFile(),
    );
    // Legacy browser text stays opaque and read-only.
    if (key === legacy) return { key, revision: 0, text: raw };
    const { format, revision, text } = JSON.parse(raw);
    if (format !== 1 || !validRevision(revision) || !validText(text))
      throw new Error('Unrecognized save envelope.');
    return { key, revision, text };
  } finally {
    await handle.close();
  }
}

// A damaged keymap must survive a campaign write. The player still gets this session's edits.
async function hydrate(file, key) {
  try {
    return await read(file, key);
  } catch (error) {
    if (key !== keyboard) throw error;
    return { key, revision: 0, text: null, blocked: true };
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

/** Profile directory selected exclusively in main. A filename never crosses the bridge. */
export function localFiles(root) {
  const known = new Map();
  let tail = Promise.resolve();
  let closed = false;
  const load = async () => {
    await tail;
    const snapshot = await Promise.all(
      [...files].map(([key, name]) => hydrate(join(root, name), key)),
    );
    for (const entry of snapshot) known.set(entry.key, entry);
    return snapshot;
  };
  const commit = (job) => {
    if (closed)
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
    closed = true;
    return tail;
  };
  return { load, commit, close };
}
