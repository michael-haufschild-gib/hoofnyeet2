/**
 * Replays an InputLog through its sim and reports the first check where the
 * replay parts from the log.
 */

import {
  type Check,
  CheckTaker,
  type InputLog,
  type LogSource,
} from './log.ts';
import type { SimDef, SummaryValue, TickEvent } from './sim.ts';

/**
 * Where a replay first parted from its log. 'state' and 'events': the
 * hashes of the check at `tick` differ. 'checks': the log lacks the check
 * the replay takes at `tick`, or holds one the replay does not take.
 * `path` names the first differing state path when the caller can tell.
 */
export interface Mismatch {
  readonly tick: number;
  readonly kind: 'state' | 'events' | 'checks';
  readonly path?: string;
}

/** A replay's outcome: the final state, its summary, and every check and event on the way. */
export interface ReplayResult<S, E> {
  readonly state: S;
  readonly summary: Readonly<Record<string, SummaryValue>>;
  /** The first check that differs from the log's; null when all agree. */
  readonly mismatch: Mismatch | null;
  readonly checks: readonly Check[];
  readonly events: readonly TickEvent<E>[];
}

/** The [AGENT FIX] error for a log this sim cannot replay. */
function unreplayable(why: string): Error {
  return new Error(
    `[AGENT FIX]: this InputLog cannot be replayed: ${why}. Replay a log recorded by this sim's InputLogRecorder, unedited.`,
  );
}

/** Throws unless `log` is format 1 for this game and rate, with ordered, in-range inputs. */
function assertReplayable(
  sim: LogSource,
  log: InputLog<unknown, unknown>,
): void {
  const { header, inputs, end } = log;
  if (header.format !== 1)
    throw unreplayable(`format ${String(header.format)} is not 1`);
  if (header.game !== sim.id || header.hz !== sim.hz)
    throw unreplayable(
      `it is ${header.game} at ${header.hz} Hz, the sim ${sim.id} at ${sim.hz} Hz`,
    );
  if (!Number.isSafeInteger(end) || end < 0)
    throw unreplayable(`end ${end} is not a tick`);
  let last = 1;
  inputs.forEach(([tick], index) => {
    if (!Number.isSafeInteger(tick) || tick < last || tick > end)
      throw unreplayable(
        `input ${index} at tick ${tick} is out of order or outside 1..${end}`,
      );
    last = tick;
  });
}

/** How check `got` differs from check `want`, or null when they are the same. */
function difference(
  want: Check | undefined,
  got: Check | undefined,
): Mismatch['kind'] | null {
  if (want === undefined || got === undefined || want[0] !== got[0])
    return 'checks';
  if (want[1] !== got[1]) return 'state';
  return want[2] === got[2] ? null : 'events';
}

/**
 * The first check where `got` parts from `want`, at the earlier of the two
 * ticks when one list lacks a check; null when they agree.
 */
function firstMismatch(
  want: readonly Check[],
  got: readonly Check[],
): Mismatch | null {
  const count = Math.max(want.length, got.length);
  for (let i = 0; i < count; i += 1) {
    const kind = difference(want[i], got[i]);
    if (kind === null) continue;
    const ticks = [want[i]?.[0], got[i]?.[0]].filter((t) => t !== undefined);
    return { tick: Math.min(...ticks), kind };
  }
  return null;
}

/**
 * Creates the sim from the log's options and steps it to `log.end`,
 * applying each tick's logged actions in order before that tick's step, as
 * the Runner did live. The checks it takes on the way are compared with the
 * log's; the replay always runs to the end, so the summary covers the whole
 * log even after a mismatch. A rules value that differs from the sim's is
 * the caller's to judge. Throws for a log of another game or rate, or with
 * inputs out of order.
 */
export function replay<S, A, E extends { readonly type: string }, O>(
  sim: SimDef<S, A, E, O>,
  log: InputLog<A, O>,
): ReplayResult<S, E> {
  assertReplayable(sim, log);
  const out: E[] = [];
  const state = sim.create(log.header.options, out);
  const taker = new CheckTaker(sim.hash);
  const events: TickEvent<E>[] = out.map((event) => [0, event]);
  const checks: Check[] = [taker.begin(state, out)];
  const actions: A[] = [];
  let next = 0;
  for (let tick = 1; tick <= log.end; tick += 1) {
    actions.length = 0;
    for (let input = log.inputs[next]; input?.[0] === tick;) {
      actions.push(input[1]);
      next += 1;
      input = log.inputs[next];
    }
    out.length = 0;
    sim.step(state, actions, out);
    for (const event of out) events.push([tick, event]);
    const check = taker.stepped(tick, state, out);
    if (check !== null) checks.push(check);
  }
  return {
    state,
    summary: sim.summary(state, events),
    mismatch: firstMismatch(log.checks, checks),
    checks,
    events,
  };
}
