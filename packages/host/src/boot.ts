/**
 * Resume tokens and the crash loop (design §3.2): the record a page keeps
 * of the level it is playing, read at boot to offer that level again after
 * the page died mid-level (iOS jetsam), and to drop to tier 3 when it dies
 * twice running.
 */

import {
  decodeSave,
  encodeSave,
  type GameId,
  type Json,
  type KvPort,
  type SaveSchema,
} from '@kiln/core';
import type { ResumeToken } from './status.ts';

/**
 * offerMs: a token younger than this is offered again (30 min). loopBoots:
 * that many boots in a row finding an unclean token force tier 3 for the
 * session. playedS: seconds of play after which a boot counts as survived.
 */
export const RESUME_POLICY = Object.freeze({
  offerMs: 30 * 60 * 1000,
  loopBoots: 2,
  playedS: 10,
});

/**
 * What the page keeps under 'kiln:boot': the live level's token (null when
 * none is live), whether the page last left on purpose (pagehide, quit, the
 * run's end), and how many boots in a row found it had not.
 */
export interface BootRecord {
  readonly token: ResumeToken | null;
  readonly clean: boolean;
  readonly crashes: number;
}

/** What a boot makes of the stored record: the token to offer, the crash count, and whether to force tier 3. */
export interface BootPlan {
  readonly offer: ResumeToken | null;
  readonly crashes: number;
  readonly tier3: boolean;
}

/** True for a JSON value, checked all the way down. */
function isJson(value: unknown): value is Json {
  if (value === null || typeof value === 'string' || typeof value === 'boolean')
    return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJson);
  if (typeof value !== 'object') return false;
  return Object.values(value).every(
    (item) => item === undefined || isJson(item),
  );
}

/** A property of untrusted data, or undefined. */
function field(raw: unknown, key: string): unknown {
  return typeof raw === 'object' && raw !== null
    ? Reflect.get(raw, key)
    : undefined;
}

/** True for a lowercase game id. */
function isGameId(value: unknown): value is GameId {
  return (
    typeof value === 'string' && value !== '' && value === value.toLowerCase()
  );
}

/** A finite number from untrusted data, or null. */
function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** The token in untrusted data, or null when any field is off. */
function tokenOf(raw: unknown): ResumeToken | null {
  const game = field(raw, 'game');
  const rules = finite(field(raw, 'rules'));
  const atMs = finite(field(raw, 'atMs'));
  const payload = field(raw, 'payload');
  if (!isGameId(game) || rules === null || atMs === null) return null;
  return isJson(payload) ? { game, rules, payload, atMs } : null;
}

/** Version 1 under 'kiln:boot'; a first boot reads it clean. */
export const BOOT_SCHEMA: SaveSchema<BootRecord> = {
  key: 'kiln:boot',
  version: 1,
  fresh: () => ({ token: null, clean: true, crashes: 0 }),
  parse: (raw) => {
    const crashes = finite(field(raw, 'crashes'));
    return {
      token: tokenOf(field(raw, 'token')),
      clean: field(raw, 'clean') !== false,
      crashes: crashes !== null && crashes > 0 ? Math.floor(crashes) : 0,
    };
  },
  migrate: {},
};

/**
 * The boot's reading of `record` at wall time `nowMs`: a token left
 * unclean less than offerMs ago is a page that died mid-level, offered
 * again and counted; loopBoots such boots in a row force tier 3. A clean
 * or older record starts the count afresh.
 */
export function planBoot(record: BootRecord, nowMs: number): BootPlan {
  const token = record.token;
  const died =
    !record.clean &&
    token !== null &&
    nowMs - token.atMs >= 0 &&
    nowMs - token.atMs < RESUME_POLICY.offerMs;
  const crashes = died ? record.crashes + 1 : 0;
  return {
    offer: died ? token : null,
    crashes,
    tier3: crashes >= RESUME_POLICY.loopBoots,
  };
}

/**
 * The record after `now` for a run's resume effect: 'unclean' keeps
 * `token` (the live level's, or null when it has none to offer) and marks
 * the page as not left on purpose; 'clean' marks it left on purpose
 * (pagehide); 'clear' drops the token, the run having ended or quit. The
 * crash count is left for the boot and survived play to move.
 */
export function recordFor(
  now: BootRecord,
  to: 'unclean' | 'clean' | 'clear',
  token: ResumeToken | null,
): BootRecord {
  if (to === 'clean') return { ...now, clean: true };
  if (to === 'clear') return { ...now, token: null, clean: true };
  return { ...now, token, clean: false };
}

/** The page's boot record over a KvPort: read once at boot, written as the run goes. */
export class BootLog {
  private record: BootRecord;
  private readonly kv: KvPort;

  /** Reads the record under BOOT_SCHEMA.key. */
  constructor(kv: KvPort) {
    this.kv = kv;
    this.record = decodeSave(BOOT_SCHEMA, (key) => kv.get(key)).value;
  }

  /** The record as stored now. */
  get current(): BootRecord {
    return this.record;
  }

  /** Stores `next`; a refused write leaves the page without a resume offer, nothing worse. */
  write(next: BootRecord): void {
    this.record = next;
    this.kv.set(BOOT_SCHEMA.key, encodeSave(BOOT_SCHEMA, next));
  }

  /** Clears the crash count once `playedTicks` ticks at `hz` reach RESUME_POLICY.playedS: this boot survived. */
  survive(playedTicks: number, hz: number): void {
    if (this.record.crashes === 0) return;
    if (playedTicks >= RESUME_POLICY.playedS * hz)
      this.write({ ...this.record, crashes: 0 });
  }
}
