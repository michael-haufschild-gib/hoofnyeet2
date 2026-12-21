import type { KvPort, KvWrite, Visibility } from '@kiln/core';

const progress = 'hoof-and-yeet:fury';
const legacy = 'hoof-and-yeet:fury:v1';
const keyboard = 'hoof-and-yeet:fury:keyboard';
const boot = 'kiln:boot';
type RecordKey =
  | typeof progress
  | typeof boot
  | typeof legacy
  | typeof keyboard;
type Revision = { key: RecordKey; text: string | null; revision: number };
type Snapshot = Revision & { blocked?: true };
type Status = 'saved' | 'writing' | 'quota' | 'blocked';
type Writer = {
  commit(
    change: Revision,
  ): Promise<{ revision: number; status: 'ok' | 'quota' | 'blocked' }>;
};

/** The entire preload contract. No renderer-specified path, method, channel or profile. */
export type DesktopProfile = Writer & {
  load(): Promise<Snapshot[]>;
  beforeExit(
    finish: () => Promise<boolean>,
    visibility: (next: Visibility) => void,
  ): void;
};

/** One in-process mirror for title, level, retry and back. Its status tracks durable completion. */
export class ProfileMirror implements KvPort {
  private readonly writer: Writer;
  private readonly records = new Map<string, string | null>();
  private readonly pending = new Map<RecordKey, Revision>();
  private readonly listeners = new Set<() => void>();
  private readonly blocked = new Set<string>();
  private revision = 0;
  private active: Promise<boolean> | null = null;
  private state: Status = 'saved';

  constructor(writer: Writer, snapshot: Snapshot[], protectProgress: boolean) {
    this.writer = writer;
    if (protectProgress) this.blocked.add(progress);
    for (const item of snapshot) {
      this.revision = Math.max(this.revision, item.revision);
      this.records.set(item.key, item.text);
      if (item.blocked) this.blocked.add(item.key);
    }
    if (
      snapshot.length !== 4 ||
      ![progress, legacy, boot, keyboard].every((key) => this.records.has(key))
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
  // Main admits a single renderer for this profile. Local writes never notify watch.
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
    if (key !== boot && key !== progress && key !== keyboard) return 'blocked';
    if (!this.records.has(key) || this.blocked.has(key)) return 'blocked';
    if (this.revision >= Number.MAX_SAFE_INTEGER) return 'blocked';
    this.records.set(key, text);
    this.pending.set(key, { key, text, revision: ++this.revision });
    void this.drain();
    return 'ok';
  }

  private async submit(job: Revision) {
    try {
      const answer = await this.writer.commit(job);
      return answer.revision === job.revision ? answer.status : 'blocked';
    } catch {
      return 'blocked';
    }
  }

  private async flush() {
    const failures = new Map<RecordKey, Revision>();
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
    this.publish('writing');
    this.active = this.flush();
    return this.active;
  }
}
