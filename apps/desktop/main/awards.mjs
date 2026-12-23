/** Published IDs are independent of translated copy, icon cells and feat order. */
export const CAMPAIGN_ACHIEVEMENTS = Object.freeze({
  paste: 'ACH_PASTE',
  flawless: 'ACH_FLAWLESS',
  untouched: 'ACH_UNTOUCHED',
  hattrick: 'ACH_HATTRICK',
  crown: 'ACH_CROWN',
  fifty: 'ACH_FIFTY',
  carpal: 'ACH_CARPAL',
  abattoir: 'ACH_ABATTOIR',
  dancer: 'ACH_DANCER',
  saint: 'ACH_SAINT',
  monster: 'ACH_MONSTER',
  hoarder: 'ACH_HOARDER',
  machinist: 'ACH_MACHINIST',
  charity: 'ACH_CHARITY',
  regular: 'ACH_REGULAR',
  taxed: 'ACH_TAXED',
  certifiable: 'ACH_CERTIFIABLE',
  sunset: 'ACH_SUNSET',
  seconds: 'ACH_SECONDS',
  overtime: 'ACH_OVERTIME',
  tourist: 'ACH_TOURIST',
  dean: 'ACH_DEAN',
  wake: 'ACH_WAKE',
  honours: 'ACH_HONOURS',
  million: 'ACH_MILLION',
});

const stats = {
  kills: 'STAT_KILLS',
  bestCombo: 'STAT_BEST_COMBO',
  best: 'STAT_BEST_SCORE',
  bestWorlds: 'STAT_LEVELS_CLEARED',
};

/** Progress ranges for both the partner CSV and optional halfway notices. */
export const CAMPAIGN_PROGRESS = Object.freeze({
  fifty: Object.freeze([stats.bestCombo, 0, 50]),
  carpal: Object.freeze([stats.bestCombo, 0, 150]),
  million: Object.freeze([stats.best, 0, 1_000_000]),
});

const maxInt = 2_147_483_647;
const featLimit = 180;
const count = (value) => Number.isSafeInteger(value) && value >= 0;

// Only the renderer migrates saves. Ignore checkpoint, Daily and stored settings.
function envelope(text) {
  if (typeof text !== 'string') return null;
  let save;
  try {
    save = JSON.parse(text);
  } catch {
    return null;
  }
  if (save?.version !== 20 || !save.data) return null;
  return save;
}

function campaign(text) {
  const save = envelope(text);
  if (!save) return null;
  const { feats } = save.data;
  if (!Array.isArray(feats) || feats.length > featLimit) return null;
  if (feats.some((id) => typeof id !== 'string')) return null;
  if (!Object.keys(stats).every((key) => count(save.data[key]))) return null;
  return save;
}

// Steamworks-FFI-Node getAllAchievements supplies apiName and unlocked.
// Partial or failed reads can never remove local earnings.
function restoredIds(rows, feats) {
  const seen = new Map();
  for (const row of rows) {
    const name = row?.apiName;
    const yes = row?.unlocked;
    if (typeof name !== 'string' || typeof yes !== 'boolean') return [];
    if (seen.has(name) && seen.get(name) !== yes) return [];
    seen.set(name, yes);
  }
  return Object.entries(CAMPAIGN_ACHIEVEMENTS)
    .filter(([id, name]) => seen.get(name) === true && !feats.includes(id))
    .map(([id]) => id);
}

function emptyView(text, rows) {
  const ids = restoredIds(rows, []);
  if (!ids.length) return text;
  if (text === null)
    return JSON.stringify({ version: 20, data: { feats: ids } });
  const save = envelope(text);
  if (!save || Object.keys(save).length !== 2) return text;
  const { data } = save;
  if (
    Object.keys(data).length !== 2 ||
    typeof data.music !== 'boolean' ||
    typeof data.effects !== 'boolean'
  )
    return text;
  return JSON.stringify({ version: 20, data: { feats: ids, ...data } });
}

/**
 * Merge an already available snapshot into the renderer's copy only.
 * The caller verifies the account across the entire read. Keep the disk
 * receipt unchanged for conflict detection and the next real game save.
 * 'empty' allows a settings-only fallback when there is no legacy progress.
 */
export function restoreCampaignFeats(text, rows, current, source = 'save') {
  if (current !== true || !Array.isArray(rows) || !rows.length) return text;
  const save = campaign(text);
  if (!save) return source === 'empty' ? emptyView(text, rows) : text;
  const { feats } = save.data;
  const ids = restoredIds(rows, feats);
  if (!ids.length || feats.length + ids.length > featLimit) return text;
  feats.push(...ids);
  return JSON.stringify(save);
}

async function read(api, job) {
  if (!job.achievement) return api.getStat(job.name);
  const unlocked = await api.unlocked(job.name);
  return typeof unlocked === 'boolean' ? Number(unlocked) : null;
}

function high(book, name) {
  return book.pending.get(name)?.value ?? book.known.get(name) ?? 0;
}

function halfway(book, job, before) {
  for (const [id, [stat, , max]] of Object.entries(CAMPAIGN_PROGRESS)) {
    if (stat !== job.name || before >= max / 2) continue;
    if (job.value < max / 2 || job.value >= max) continue;
    const name = CAMPAIGN_ACHIEVEMENTS[id];
    if (!high(book, name)) return { job, name, max };
  }
  return null;
}

function raise(book, name, value, achievement, announce = false) {
  const before = high(book, name);
  if (value <= before) return false;
  const job = { name, value, achievement, retry: false };
  // Replacing an in-flight goal moves it to the end of the current pass.
  book.pending.delete(name);
  book.pending.set(name, job);
  if (announce) book.next ??= halfway(book, job, before);
  return true;
}

function collect(book, data, announce) {
  let changed = false;
  const earned = new Set(data.feats);
  for (const [id, name] of Object.entries(CAMPAIGN_ACHIEVEMENTS)) {
    if (earned.has(id) && raise(book, name, 1, true)) changed = true;
  }
  for (const [key, name] of Object.entries(stats)) {
    const value = Math.min(maxInt, data[key]);
    if (raise(book, name, value, false, announce)) changed = true;
  }
  return changed;
}

function submit(book, text, source) {
  book.active = null;
  book.next = null;
  if (book.closed) return false;
  const data = campaign(text)?.data;
  const announce =
    source === 'live' &&
    book.loaded &&
    !book.flight &&
    typeof book.api.progress === 'function';
  book.loaded = Boolean(data);
  if (!data) return false;
  const changed = collect(book, data, announce);
  // Only a flush started with this commit can show a toast. No backfill
  // after a reconnect, even if a first read or a later write was deferred.
  if (book.next)
    queueMicrotask(() => {
      book.next = null;
    });
  return changed;
}

async function indicate(book, job, previous) {
  const point = book.active;
  if (point?.job !== job || previous >= point.max / 2) return false;
  try {
    const earned = await book.api.unlocked(point.name);
    if (earned !== false || book.active !== point) return false;
    return await book.api.progress(point.name, job.value, point.max);
  } catch {
    // A notification is cosmetic and must never queue a second store.
    return false;
  }
}

function live(book, job) {
  return !book.closed && book.pending.get(job.name) === job;
}

async function reconcile(book, job) {
  const { name, value } = job;
  try {
    const current = await read(book.api, job);
    if (!live(book, job) || !count(current) || current > maxInt) return null;
    // A failed StoreStats can leave the requested value in Steam's local
    // cache. Retry an equal write, but never lower a newer server value.
    if (current > value || (current === value && !job.retry)) return current;
    job.retry = true;
    const sent = job.achievement
      ? await book.api.unlock(name)
      : await book.api.setStat(name, value);
    if (sent !== true) return null;
    if (book.active) void indicate(book, job, current);
    return value;
  } catch {
    return null;
  }
}

async function drain(book) {
  try {
    for (const job of book.pending.values()) {
      const accepted = await reconcile(book, job);
      if (accepted === null || !live(book, job)) continue;
      book.known.set(job.name, accepted);
      book.pending.delete(job.name);
    }
    return !book.closed && book.pending.size === 0;
  } finally {
    book.flight = null;
  }
}

/**
 * One instance per verified Steam session. Offer a loaded campaign silently.
 * Use 'live' only on a confirmed connected account's durable game commit,
 * followed immediately by flush(). Recheck the account inside each API call.
 * Success means accepted by the binding, not confirmed by Steam's servers.
 */
export function campaignAwards(api) {
  const book = {
    api,
    known: new Map(),
    pending: new Map(),
    closed: false,
    loaded: false,
    next: null,
    active: null,
    flight: null,
  };

  function flush() {
    if (book.closed) return Promise.resolve(false);
    if (book.flight) return book.flight;
    book.active = book.next;
    book.next = null;
    book.flight = Promise.resolve().then(() => drain(book));
    return book.flight;
  }

  function close() {
    book.closed = true;
    book.next = null;
    book.active = null;
    book.pending.clear();
    book.known.clear();
  }

  return {
    offer: (text, source = 'load') => submit(book, text, source),
    flush,
    close,
  };
}
