import {
  decodeSave,
  type KvPort,
  type KvWrite,
  type SaveSchema,
} from '@kiln/core';

/** Changes are ordered per installed profile, including tombstones for deleted settings. */
export type ProfileChange = {
  key: string;
  text: string | null;
  revision: number;
};

/** One row per declared key, including absent and protected values. */
export type ProfileRecord = ProfileChange & { blocked?: true };

/** The acknowledgement names the revision that actually reached durable storage. */
export interface ProfileWriter {
  commit(
    change: ProfileChange,
  ): Promise<{ revision: number; status: 'ok' | 'quota' | 'blocked' }>;
}

type Status = 'saved' | 'writing' | 'quota' | 'blocked';
type Access = { writable: readonly string[]; readOnly: readonly string[] };

/** Decode the campaign before enabling writes. Native stores keep a damaged or newer original. */
export function readProfile<T>(
  writer: ProfileWriter,
  snapshot: readonly ProfileRecord[],
  schema: SaveSchema<T>,
  device: readonly string[],
) {
  const opened = decodeSave(
    schema,
    (key) => snapshot.find((item) => item.key === key)?.text ?? null,
  );
  const legacy = schema.legacy?.map((old) => old.key) ?? [];
  if (opened.from === 'fresh' && opened.why !== 'empty')
    return new ProfileMirror(writer, snapshot, {
      writable: device,
      readOnly: [schema.key, ...legacy],
    });
  return new ProfileMirror(writer, snapshot, {
    writable: [...device, schema.key],
    readOnly: legacy,
  });
}

function validRecord(item: ProfileRecord) {
  return (
    Number.isSafeInteger(item.revision) &&
    item.revision >= 0 &&
    (item.text === null || typeof item.text === 'string') &&
    (item.blocked === undefined || item.blocked === true)
  );
}

/** One in-process mirror for title, level, retry and back. Its status tracks durable completion. */
export class ProfileMirror implements KvPort {
  private readonly writer: ProfileWriter;
  private readonly writable: readonly string[];
  private readonly records = new Map<string, string | null>();
  private readonly pending = new Map<string, ProfileChange>();
  private readonly listeners = new Set<() => void>();
  private readonly blocked = new Set<string>();
  private revision = 0;
  private active: Promise<boolean> | null = null;
  private state: Status = 'saved';

  constructor(
    writer: ProfileWriter,
    snapshot: readonly ProfileRecord[],
    access: Access,
  ) {
    this.writer = writer;
    this.writable = [...access.writable];
    for (const item of snapshot) {
      if (!validRecord(item)) throw new Error('Invalid profile record.');
      this.revision = Math.max(this.revision, item.revision);
      this.records.set(item.key, item.text);
      if (item.blocked) this.blocked.add(item.key);
    }
    const expected = [...access.writable, ...access.readOnly];
    if (
      snapshot.length !== expected.length ||
      new Set(expected).size !== expected.length ||
      !expected.every((key) => this.records.has(key))
    )
      throw new Error('Incomplete profile read.');
  }

  get(key: string, failed?: (reason: Exclude<KvWrite, 'ok'>) => void) {
    const text = this.records.get(key);
    if (text === undefined || (text === null && this.blocked.has(key)))
      failed?.('blocked');
    return text ?? null;
  }
  set(key: string, text: string) {
    return this.change(key, text);
  }
  remove(key: string) {
    return this.change(key, null);
  }
  // A shell admits a single renderer for this profile. Local writes never notify watch.
  watch() {
    return () => undefined;
  }

  status = () => this.state;

  observe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(status: Status) {
    if (this.state === status) return;
    this.state = status;
    for (const listener of this.listeners) listener();
  }

  private change(key: string, text: string | null): KvWrite {
    if (!this.writable.includes(key)) return 'blocked';
    if (!this.records.has(key) || this.blocked.has(key)) return 'blocked';
    if (this.revision >= Number.MAX_SAFE_INTEGER) return 'blocked';
    this.records.set(key, text);
    this.pending.set(key, { key, text, revision: ++this.revision });
    void this.drain();
    return 'ok';
  }

  private async submit(job: ProfileChange) {
    try {
      const answer = await this.writer.commit(job);
      if (answer.revision !== job.revision) return 'blocked';
      return answer.status === 'ok' || answer.status === 'quota'
        ? answer.status
        : 'blocked';
    } catch {
      return 'blocked';
    }
  }

  private async flush() {
    const failures = new Map<string, ProfileChange>();
    let issue: Status = 'saved';
    for (;;) {
      const job = Array.from(this.pending.values()).find(
        (v) => failures.get(v.key) !== v,
      );
      if (!job) break;
      const result = await this.submit(job);
      if (this.pending.get(job.key) !== job) continue;
      if (result === 'ok') this.pending.delete(job.key);
      else {
        failures.set(job.key, job);
        issue = result;
      }
    }
    this.active = null;
    const done = this.pending.size === 0;
    this.publish(done ? 'saved' : issue);
    return done;
  }

  drain() {
    if (this.active) return this.active;
    if (!this.pending.size) return Promise.resolve(true);
    // Hide and exit observers may synchronously ask for the same receipts.
    this.active = this.flush();
    this.publish('writing');
    return this.active;
  }
}
