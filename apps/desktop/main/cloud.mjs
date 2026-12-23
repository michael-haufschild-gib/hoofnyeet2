import { localFiles } from './files.mjs';

const campaign = 'hoof-and-yeet:fury';
const legacy = campaign + ':v1';
const current = 20;
const defaults = { music: true, effects: true };

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function envelope(text) {
  const value = JSON.parse(text);
  if (
    !object(value) ||
    Object.keys(value).length !== 2 ||
    !Number.isSafeInteger(value.version) ||
    value.version < 1 ||
    value.version > current ||
    !object(value.data)
  )
    throw new Error('Unsupported profile record.');
  return value;
}

function mix(music, effects) {
  if (typeof music !== 'boolean' || typeof effects !== 'boolean')
    throw new Error('Invalid sound settings.');
  return { music, effects };
}

function preference(record) {
  if (record.blocked) return null;
  if (!record.revision) return defaults;
  try {
    const { version, data } = envelope(record.text);
    if (version === 1 && Object.keys(data).length === 2)
      return mix(data.music, data.effects);
  } catch {
    return null;
  }
  return null;
}

// Audio carried by a foreign campaign can never set this machine's switches.
function joinSound(row, old, local, sound) {
  if (row.text !== null) {
    const save = envelope(row.text);
    const { music = true, effects = true } = save.data;
    mix(music, effects);
    row.text = JSON.stringify({ ...save, data: { ...save.data, ...sound } });
  } else if (row.revision) throw new Error('Missing campaign data.');
  else if (old.text !== null) {
    const data = JSON.parse(old.text);
    if (!object(data)) throw new Error('Invalid legacy profile.');
    if (local) old.text = JSON.stringify({ ...data, ...sound });
  } else if (local) {
    // Cloud can remove a campaign without removing this computer's mute.
    row.text = JSON.stringify({ version: current, data: sound });
  }
}

function project(snapshot, privateKey) {
  const rows = snapshot
    .filter((row) => row.key !== privateKey)
    .map((row) => ({ ...row }));
  const device = snapshot.find((row) => row.key === privateKey);
  const row = rows.find((entry) => entry.key === campaign);
  const old = rows.find((entry) => entry.key === legacy);
  const settings = preference(device);
  const sound = settings ?? defaults;
  const text = row.text;
  try {
    joinSound(row, old, device.revision > 0 && settings !== null, sound);
  } catch {
    row.blocked = true;
    return { rows, state: null };
  }
  if (settings) row.revision = Math.max(row.revision, device.revision);
  const saved = { revision: row.revision, text, sound };
  return { rows, state: { saved, pending: null, protectedMix: !settings } };
}

function separate(job, prior) {
  const { version, data } = envelope(job.text);
  if (version !== current) throw new Error('Expected the current campaign.');
  const { music = prior.music, effects = prior.effects, ...rest } = data;
  return {
    revision: job.revision,
    text: JSON.stringify({ version, data: rest }),
    sound: mix(music, effects),
  };
}

function sameSound(a, b) {
  return a.music === b.music && a.effects === b.effects;
}

function stale(next, prior) {
  if (next.revision !== prior.revision) return next.revision < prior.revision;
  return next.text !== prior.text || !sameSound(next.sound, prior.sound);
}

function writePlan(state, prior, next) {
  // Keep the revision durable on a sound-only edit without re-syncing the game.
  const changed = next.text !== prior.text;
  const local = !changed || !sameSound(next.sound, state.saved.sound);
  if (local && state.protectedMix) return null;
  return { changed, local };
}

async function store(files, state, job) {
  const prior = state.pending ?? state.saved;
  const next = separate(job, prior.sound);
  if (stale(next, prior)) return 'blocked';
  if (prior.text === null && !(await files.unchanged(legacy))) return 'blocked';
  if (!state.protectedMix && !(await files.unchanged(files.sound)))
    return 'blocked';
  if (next.revision === state.saved.revision)
    return (await files.unchanged(campaign)) ? 'ok' : 'blocked';

  const plan = writePlan(state, prior, next);
  if (!plan) return 'blocked';
  return persist(files, state, next, plan);
}

// Each file is an independent atomic replacement. Commit the checkpoint
// first. A lost sound acknowledgement must allow the exact same revision
// to retry without writing the campaign twice.
async function persist(files, state, next, { changed, local }) {
  const { revision } = next;
  if (changed) {
    const result = await files.commit({
      key: campaign,
      revision,
      text: next.text,
    });
    if (result.status !== 'ok') return result.status;
    state.pending = next;
  }
  if (local) {
    if (!(await files.unchanged(campaign))) return 'blocked';
    const text = JSON.stringify({ version: 1, data: next.sound });
    const result = await files.commit({ key: files.sound, revision, text });
    if (result.status !== 'ok') return result.status;
  }
  state.saved = next;
  state.pending = null;
  return 'ok';
}

async function commitRecord(files, state, change, denied) {
  if (state === undefined) return denied;
  if (change.key !== campaign) return files.commit(change);
  if (!state || typeof change.text !== 'string') return denied;
  try {
    return {
      revision: change.revision,
      status: await store(files, state, change),
    };
  } catch {
    return denied;
  }
}

/**
 * Steam Auto-Cloud owns exactly progress.kv in this account's folder.
 * The renderer sees its usual four records, with this machine's audio
 * joined into progress. Use ordinary localFiles for offline profiles.
 */
export function steamFiles(folder) {
  const files = localFiles(folder, { withSound: true });
  let state;
  let closed = false;
  let tail = Promise.resolve();
  function queue(run) {
    if (closed) return Promise.reject(new Error('Profile closed.'));
    const result = tail.then(run);
    // A failed read rejects its caller but does not poison a later reload.
    tail = Promise.allSettled([result]);
    return result;
  }

  function load() {
    return queue(async () => {
      state = undefined;
      const opened = project(await files.load(), files.sound);
      state = opened.state;
      return opened.rows;
    });
  }

  function previous() {
    return queue(async () => {
      state = undefined;
      return project(await files.previous(), files.sound).rows;
    });
  }

  function commit(job) {
    const revision =
      Number.isSafeInteger(job?.revision) && job.revision > 0
        ? job.revision
        : 0;
    const denied = { revision, status: 'blocked' };
    if (closed || !revision || typeof job.key !== 'string')
      return Promise.resolve(denied);
    const change = { key: job.key, revision, text: job.text };
    return queue(() => commitRecord(files, state, change, denied));
  }

  function close() {
    closed = true;
    return tail.then(() => files.close());
  }
  return { load, previous, commit, close };
}
