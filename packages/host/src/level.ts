/**
 * One level of a run: the sim state, the Runner stepping it on the run's
 * clock, and the recorder writing its InputLog, live or replaying a log.
 */

import {
  type Check,
  CHECK_EVERY,
  type ClockPort,
  type DeepReadonly,
  hashSeed,
  type InputLog,
  InputLogRecorder,
  type InputLogWriter,
  type LogSource,
  type Mismatch,
  Runner,
  type RunnerOptions,
  type SimDef,
  stateHash,
} from '@kiln/core';
import type { ActionMap } from '@kiln/platform';

/**
 * `sim` stepped with the actions `log` applies at each tick instead of the
 * live ones, each told to `record` as it is applied. `sim` is a plain
 * object, as SimDefs are.
 */
function replaying<S, A, E extends { readonly type: string }, O>(
  sim: SimDef<S, A, E, O>,
  log: InputLog<A, unknown>,
  record: (tick: number, action: A) => void,
): SimDef<S, A, E, O> {
  let tick = 0;
  let next = 0;
  const batch: A[] = [];
  return {
    ...sim,
    step(s, _live, out) {
      tick += 1;
      batch.length = 0;
      for (
        let input = log.inputs[next];
        input?.[0] === tick;
        input = log.inputs[next]
      ) {
        batch.push(input[1]);
        record(tick, input[1]);
        next += 1;
      }
      sim.step(s, batch, out);
    },
  };
}

/**
 * Throws an [AGENT FIX] error unless `log` replays on `sim` at `options`:
 * format 1 of the sim's game, rules and rate, recorded at the same options.
 */
export function assertReplays<O>(
  sim: LogSource,
  options: O,
  log: InputLog<unknown, O>,
): void {
  const { format, game, rules, hz } = log.header;
  const want = `${sim.id} rules ${sim.rules} at ${sim.hz} Hz`;
  const got = `${game} rules ${rules} at ${hz} Hz`;
  if (format !== 1 || got !== want)
    throw new RangeError(
      `[AGENT FIX]: this replay is a log of ${got} (format ${format}), and the game is ${want}; replay a log this game recorded under its current rules.`,
    );
  if (stateHash(options, sim.hash) !== stateHash(log.header.options, sim.hash))
    throw new RangeError(
      '[AGENT FIX]: this replay was started at options other than its log header holds; start it at replay.header.options.',
    );
}

/** A replay that parted from its log: Retry would part the same way. */
export class ReplayParted extends Error {}

/** How check `got` differs from `want`, the log's check at that tick; null when they agree. */
function parting(
  want: Check | undefined,
  got: Check | undefined,
): Mismatch['kind'] | null {
  if (want === undefined || got === undefined) return 'checks';
  if (want[1] !== got[1]) return 'state';
  return want[2] === got[2] ? null : 'events';
}

/**
 * `recorder`, holding each check a replay takes up to `log.end` against
 * the log's check at that tick; throws ReplayParted at the first that
 * differs. Past its end the replay plays on unchecked.
 */
function checking<A, O>(
  recorder: InputLogRecorder<A, O>,
  log: InputLog<A, unknown>,
): InputLogWriter<A> {
  const check = (tick: number): void => {
    const want = log.checks.find(([at]) => at === tick);
    const kind = parting(want, recorder.log().checks.at(-1));
    if (kind !== null)
      throw new ReplayParted(
        `[AGENT FIX]: the replay parted from its log at the tick ${tick} check (${kind}); the sim no longer plays this log as it was recorded. Bump its rules if the change was meant, else bisect to the first bad tick.`,
      );
  };
  check(0);
  return {
    input: (tick, action) => recorder.input(tick, action),
    stepped(tick, s, events) {
      recorder.stepped(tick, s, events);
      if (tick % CHECK_EVERY === 0 && tick <= log.end) check(tick);
    },
  };
}

/** Every action `input` presses, so a platform action reads as the game's own. */
export function actionsOf<A>(input: ActionMap<A>): readonly A[] {
  return [
    ...(input.chords ? [input.chords.cancel] : []),
    ...(input.chords?.pairs ?? []).map((entry) => entry[2]),
    ...(input.chords?.release ?? []).map((entry) => entry[1]),
    ...Object.values(input.keys ?? {}),
    ...Object.values(input.mouse ?? {}),
    ...Object.values(input.pad ?? {}),
    ...(input.zones ?? []).map((zone) => zone.action),
  ];
}

/**
 * True for every value: each value of a concrete T is a DeepReadonly<T>, but
 * TypeScript cannot show it for a generic T. This guard says it once, for
 * the view the host hands presenters and the game's functions.
 */
function isView<T>(_s: T): _s is T & DeepReadonly<T> {
  return true;
}

/** A level's sim, Runner and log. */
export class Level<S, A, E extends { readonly type: string }, O> {
  /** The state the sim steps in place, as the game's functions read it. */
  readonly view: DeepReadonly<S>;
  readonly runner: Runner<S, A, E>;
  readonly recorder: InputLogRecorder<A, O>;
  /** create's events, tick 0's. */
  readonly created: readonly E[];
  /** The view seed: hashSeed of the options' stateHash, so the same level draws the same. */
  readonly seed: number;
  /** True while it replays a log, which ignores live input. */
  readonly replay: boolean;

  /**
   * Creates the sim from `options` and a Runner on `clock` (rebased to 0
   * now) meeting frame gaps by `stall`, replaying `log` when one is given
   * (assertReplays holds for it): a check that parts from the log's throws
   * ReplayParted.
   */
  constructor(
    sim: SimDef<S, A, E, O>,
    options: O,
    clock: ClockPort,
    log: InputLog<A, unknown> | null,
    stall?: RunnerOptions<A>['stall'],
  ) {
    const created: E[] = [];
    const state = sim.create(options, created);
    if (!isView(state))
      throw new TypeError(
        '[AGENT FIX]: isView holds for every value; restore it.',
      );
    this.view = state;
    this.created = created;
    this.recorder = new InputLogRecorder<A, O>(sim, options, state, created);
    this.seed = hashSeed(stateHash(options, sim.hash));
    this.replay = log !== null;
    const recorder = this.recorder;
    const stepped =
      log === null
        ? sim
        : replaying(sim, log, (tick, action) => recorder.input(tick, action));
    const writer = log === null ? recorder : checking(recorder, log);
    this.runner = new Runner(stepped, state, { clock, log: writer, stall });
  }

  /** A replay carries its own recorded releases, even when replayed in one sitting. */
  resume(cancel?: A): void {
    this.runner.resume(this.replay ? undefined : cancel);
  }

  /** Queues a live action, stamped `eventMs` or untimed (null); a replay ignores it. */
  input(action: A, eventMs: number | null): void {
    if (!this.replay) this.runner.input(action, eventMs);
  }
}
