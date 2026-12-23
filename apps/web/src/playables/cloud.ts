import type {
  ProfileChange,
  ProfileRecord,
  ProfileWriter,
} from '@kiln/platform';

type Game = {
  readonly finalCheckpoint?: boolean;
  loadData(): Promise<string>;
  saveData(payload: string): Promise<void>;
};

type Snapshot = {
  status: 'ready' | 'unavailable' | 'protected';
  records: ProfileRecord[];
  writer: ProfileWriter;
  recovered: () => boolean;
};

/** The campaign envelope the portal can write. Verified against a real game save at build time. */
export const PLAYABLES_CAMPAIGN_VERSION = 20;

const progress = 'hoof-and-yeet:fury';
const legacy = progress + ':v1';
const boot = 'kiln:boot';
const keyboard = progress + ':keyboard';
// Only the game interprets a record's contents or migrates it.
const versions = new Map([
  [progress, PLAYABLES_CAMPAIGN_VERSION],
  [legacy, 0],
  [boot, 1],
  [keyboard, 2],
]);
const limit = 3 * 1024 * 1024;

function tooLarge(text: string) {
  return (
    text.length * 2 >= limit ||
    new TextEncoder().encode(text).byteLength >= limit
  );
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function supported(key: string, text: string, writing: boolean) {
  if (/[\uD800-\uDFFF]/u.test(text)) return false;
  const envelope: unknown = JSON.parse(text);
  if (!object(envelope)) return false;
  if (key === legacy) return !writing;
  const current = versions.get(key);
  const { version, data } = envelope;
  if (!current || !object(data) || Object.keys(envelope).length !== 2)
    return false;
  if (writing) return version === current;
  return (
    typeof version === 'number' &&
    Number.isInteger(version) &&
    version > 0 &&
    version <= current
  );
}

function validRevision(value: unknown, writing: boolean): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= (writing ? 1 : 0)
  );
}

function valid(value: unknown, writing: boolean): value is ProfileChange {
  if (!object(value) || Object.keys(value).length !== 3) return false;
  const { key, revision, text } = value;
  if (typeof key !== 'string' || !versions.has(key)) return false;
  if (!validRevision(revision, writing)) return false;
  if (text === null) return revision === 0 || key === keyboard;
  return typeof text === 'string' && supported(key, text, writing);
}

function initial(): ProfileRecord[] {
  return Array.from(versions.keys(), (key) => ({
    key,
    revision: 0,
    text: null,
  }));
}

function decode(payload: string) {
  if (payload === '') return initial();
  if (typeof payload !== 'string' || tooLarge(payload)) return null;
  const parsed: unknown = JSON.parse(payload);
  if (
    !object(parsed) ||
    parsed.version !== 1 ||
    Object.keys(parsed).length !== 2
  )
    return null;
  // V1 writes compact JSON. A duplicate member must never disappear on rewrite.
  const records = readRecords(parsed.records);
  return records && JSON.stringify(parsed) === payload ? records : null;
}

function readRecords(rows: unknown) {
  if (!Array.isArray(rows) || rows.length !== versions.size) return null;
  const records: ProfileRecord[] = [];
  for (const row of rows) {
    if (!valid(row, false) || records.some((item) => item.key === row.key))
      return null;
    records.push(row);
  }
  return records;
}

function unsaved(status: 'unavailable' | 'protected'): Snapshot {
  return {
    status,
    recovered: () => false,
    records: initial().map((row) => ({ ...row, blocked: true })),
    writer: {
      async commit({ revision }) {
        return { revision, status: 'blocked' };
      },
    },
  };
}

// A reload on the same SDK object fences off old callbacks. A dispatched
// save must settle first, but an obsolete read need not hold up Retry.
type Owner = {
  tail: Promise<void> | null;
  opening: 'initial' | 'recheck' | 'changed';
};
const owners = new WeakMap<Game, Owner>();
type Status = Awaited<ReturnType<ProfileWriter['commit']>>['status'];

// One drain can send rev 3 of the campaign before rev 2 of a setting.
// Compare revisions within their own key, never against the whole payload.
function knownStatus(
  job: ProfileChange,
  rows: readonly ProfileRecord[],
  delivered: boolean,
): Status | undefined {
  if (typeof job.text === 'string' && job.text.length * 2 >= limit)
    return 'quota';
  if (!valid(job, true)) return 'blocked';
  const old = rows.find((row) => row.key === job.key);
  if (!old || job.revision < old.revision) return 'blocked';
  if (job.revision > old.revision) return undefined;
  if (job.text !== old.text) return 'blocked';
  return delivered ? 'ok' : undefined;
}

class CloudWriter implements ProfileWriter {
  private readonly game: Game;
  private readonly owner: Owner;
  private rows: ProfileRecord[];
  private confirmed: string;
  private uncertain: string | undefined;

  constructor(
    game: Game,
    owner: Owner,
    records: ProfileRecord[],
    loaded: string,
  ) {
    this.game = game;
    this.owner = owner;
    this.rows = records.map((row) => ({ ...row }));
    this.confirmed = loaded;
  }

  // The last pause can be the last callback. A checkpoint immediately after
  // the opening read can go out inline, but a deferred marker needs a live read.
  private needsRead() {
    if (this.uncertain !== undefined) return true;
    if (this.confirmed !== '') return false;
    return !this.game.finalCheckpoint || this.owner.opening === 'recheck';
  }

  private async confirm() {
    this.owner.opening = 'recheck';
    const seen = await this.game.loadData();
    // A missed acknowledgement can mean either snapshot is in the cloud.
    if (
      seen !== this.confirmed &&
      (this.uncertain === undefined || seen !== this.uncertain)
    ) {
      if (this.uncertain === undefined) this.owner.opening = 'changed';
      return false;
    }
    this.confirmed = seen;
    return true;
  }

  private ownsSlot() {
    return (
      this.owner === owners.get(this.game) && this.owner.opening !== 'changed'
    );
  }

  private async store(job: ProfileChange): Promise<Status> {
    if (!this.ownsSlot()) return 'blocked';
    const settled = this.uncertain === undefined;
    const done = knownStatus(job, this.rows, settled);
    if (done) return done;
    const next = this.rows.map((row) => (row.key === job.key ? job : row));
    const payload = JSON.stringify({ version: 1, records: next });
    if (tooLarge(payload)) return 'quota';

    // A rejected response can look exactly like an empty slot. Crash tracking
    // alone must never create the save. Include it with the first player edit.
    if (this.confirmed === '' && settled && job.key === boot) {
      this.rows = next;
      this.owner.opening = 'recheck';
      return 'ok';
    }
    if (this.needsRead() && !(await this.confirm())) return 'blocked';
    if (!this.ownsSlot()) return 'blocked';
    this.rows = next;
    this.uncertain = payload;
    await this.game.saveData(payload);
    this.confirmed = payload;
    this.uncertain = undefined;
    return 'ok';
  }

  private async acknowledge(job: ProfileChange) {
    const revision = job.revision;
    let status: Status;
    try {
      status = await this.store(job);
    } catch (error) {
      status =
        object(error) && error.errorType === 'SIZE_LIMIT_EXCEEDED'
          ? 'quota'
          : 'blocked';
    }
    return { revision, status };
  }

  // Claim the queue before calling the SDK. Its pause callback can be
  // the final task on this page, so an idle writer must start inline.
  async commit({ key, text, revision }: ProfileChange) {
    const previous = this.owner.tail;
    let release: (() => void) | undefined;
    const tail = new Promise<void>((finish) => {
      release = finish;
    });
    this.owner.tail = tail;
    try {
      if (previous) await previous;
      return await this.acknowledge({ key, text, revision });
    } finally {
      if (this.owner.tail === tail) this.owner.tail = null;
      release?.();
    }
  }
}

/**
 * Load before opening Fury. On a failed or protected read, offer Retry
 * or explicitly unsaved play. That snapshot can never write back to YouTube.
 */
export async function readPlayablesCloud(game: Game): Promise<Snapshot> {
  const owner: Owner = {
    tail: owners.get(game)?.tail ?? null,
    opening: 'initial',
  };
  owners.set(game, owner);
  await owner.tail;
  owner.tail = null;
  if (owner !== owners.get(game)) return unsaved('unavailable');
  let payload: string;
  try {
    payload = await game.loadData();
  } catch {
    return unsaved('unavailable');
  }
  if (owner !== owners.get(game)) return unsaved('unavailable');
  try {
    const records = decode(payload);
    if (!records) return unsaved('protected');
    return {
      status: 'ready',
      recovered: () => owner.opening === 'changed',
      records,
      writer: new CloudWriter(game, owner, records, payload),
    };
  } catch {
    return unsaved('protected');
  }
}
