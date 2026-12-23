import type { FURY_SAVE, FuryServices } from '@game/fury';
import {
  decodeSave,
  type KvPort,
  type KvWrite,
  type LifecycleEvent,
  type LifecyclePort,
  type Visibility,
} from '@kiln/core';
import type {
  ProfileWriter,
  ProfileRecord,
  ProfileMirror,
} from '@kiln/platform';

/** Preload owns profile selection, file paths and shutdown. */
export type DesktopProfile = ProfileWriter & {
  readonly digits?: (
    left: number,
    top: number,
    width: number,
    height: number,
  ) => void;
  readonly activity?: FuryServices['onActivity'];
  load(which?: 'previous'): Promise<ProfileRecord[] | null>;
  retry(): void;
  beforeExit(
    finish: () => Promise<boolean>,
    visibility: (next: Visibility) => void,
  ): void;
};

type Schema = typeof FURY_SAVE;
type DiskOrBackup =
  | { kind: 'disk'; records: ProfileRecord[] }
  | { kind: 'backup'; level: number; accept(): Promise<KvPort> };

function field(source: unknown, name: string): unknown {
  return typeof source === 'object' && source !== null
    ? Reflect.get(source, name)
    : undefined;
}

// A damaged envelope may still advertise a newer version even when data is missing.
function knownDamage(text: string, schema: Schema) {
  try {
    const version = field(JSON.parse(text), 'version');
    return typeof version !== 'number' || version <= schema.version;
  } catch {
    return true;
  }
}

function damaged(schema: Schema, records: ProfileRecord[]) {
  const row = records.find((item) => item.key === schema.key);
  if (!row) throw new Error('Missing campaign record.');
  if (row.text === null) return row.blocked === true;
  const found = decodeSave(schema, () => row.text);
  if (found.from === 'fresh')
    return found.why === 'corrupt' && knownDamage(row.text, schema);
  // A partial settings save without a run is valid. A specified checkpoint
  // must still identify its run after Fury's tolerant reader fills defaults.
  const raw = field(field(JSON.parse(row.text), 'data'), 'run');
  if (raw === null || raw === undefined) return false;
  const run = found.value.run;
  return (
    !run || field(raw, 'seed') !== run.seed || field(raw, 'stop') !== run.stop
  );
}

function unchanged(raw: unknown, clean: unknown): boolean {
  if (raw === clean) return !Number.isInteger(raw) || Number.isSafeInteger(raw);
  if (!raw || !clean || typeof raw !== 'object' || typeof clean !== 'object')
    return false;
  const keys = Object.keys(raw);
  return (
    Array.isArray(raw) === Array.isArray(clean) &&
    keys.length === Object.keys(clean).length &&
    keys.every(
      (k) =>
        Object.hasOwn(clean, k) && unchanged(field(raw, k), field(clean, k)),
    )
  );
}

function verifyCopy(schema: Schema, records: ProfileRecord[] | null) {
  const row = records?.find((item) => item.key === schema.key);
  if (!row?.text || row.blocked) throw new Error('Checkpoint unavailable.');
  const save = decodeSave(schema, () => row.text);
  const run = save.value.run;
  if (!run || !Number.isSafeInteger(run.stop + 1))
    throw new Error('Invalid checkpoint.');
  // No repaired perks, counters or timing receipts in the offered checkpoint.
  const data = field(JSON.parse(row.text), 'data');
  if (
    !data ||
    typeof data !== 'object' ||
    !unchanged({ ...save.value, ...data }, save.value)
  )
    throw new Error('Incomplete checkpoint.');
  return run.stop + 1;
}

// Keep the title, Continue, Again and local key changes on one disposable store.
// There is no writer, external tab or promise of a durable acknowledgement.
function temporaryProfile(schema: Schema, rows: ProfileRecord[]): KvPort {
  const memory = new Map<string, string | null>();
  for (const row of rows)
    if (!schema.legacy?.some((old) => old.key === row.key))
      memory.set(row.key, row.text);
  const change = (key: string, text: string | null): KvWrite => {
    if (!memory.has(key)) return 'blocked';
    memory.set(key, text);
    return 'ok';
  };
  return {
    get: (key) => memory.get(key) ?? null,
    set: change,
    remove: (key) => change(key, null),
    watch: () => () => undefined,
  };
}

/** Check a previous copy on damage only. A separate user decision must revalidate the same files. */
export async function inspectDesktopSave(
  schema: Schema,
  bridge: Pick<DesktopProfile, 'load'>,
  records: ProfileRecord[] | null,
): Promise<DiskOrBackup> {
  if (records && !damaged(schema, records)) return { kind: 'disk', records };
  const level = verifyCopy(schema, await bridge.load('previous'));
  return {
    kind: 'backup',
    level,
    async accept() {
      const rows = await bridge.load('previous');
      if (!rows || verifyCopy(schema, rows) !== level)
        throw new Error('Checkpoint changed.');
      return temporaryProfile(schema, rows);
    },
  };
}

/**
 * The first React commit can be an empty main while the host opens.
 * Remove the cartoon in the same paint as the title or a recovery screen.
 */
export function keepOpening(root: HTMLElement, opening: HTMLElement) {
  const watch = new MutationObserver(() => {
    if (!root.querySelector(':scope > main > *')) return;
    watch.disconnect();
    opening.remove();
  });
  watch.observe(root, { childList: true, subtree: true });
}

/** Close uses the host's clean page exit, even after a minimize already flushed the run. */
export function exitLifecycle(
  bridge: DesktopProfile,
  mirror?: ProfileMirror,
): LifecyclePort {
  const listeners = new Set<(event: LifecycleEvent) => void>();
  let visibility: Visibility = 'visible';
  const report = (next: Visibility, event: LifecycleEvent) => {
    if (visibility === next && event !== 'pagehide') return;
    visibility = next;
    for (const listener of listeners) listener(event);
  };
  bridge.beforeExit(
    async () => {
      report('hidden', 'pagehide');
      return mirror ? mirror.drain() : true;
    },
    (next) => report(next, next),
  );
  return {
    get visibility() {
      return visibility;
    },
    on(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
