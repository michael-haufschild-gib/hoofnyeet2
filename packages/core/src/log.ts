/**
 * InputLog format 1: a run as its options and the actions applied at each
 * tick, with state and event hashes taken along the way, so a replay can
 * prove it reached the same states (design §3.1).
 */

import { eventHash, type HashOptions, stateHash } from './hash.ts';
import type { Json } from './json.ts';
import type { GameId } from './sim.ts';

/** Ticks between two checks; the first check is at tick 0, right after create. */
export const CHECK_EVERY = 120;

/** One check: the tick, stateHash of the state, eventHash of the event window. */
export type Check = readonly [tick: number, state: string, events: string];

/** What a log records about the run besides its inputs. */
export interface InputLogHeader<O = Json> {
  readonly format: 1;
  readonly game: string;
  readonly rules: number;
  readonly hz: number;
  readonly options: O;
  /** Library versions and the like; informational, replay never reads it. */
  readonly engine: Readonly<Record<string, string>>;
}

/**
 * A replayable run. An input's tick is the step that applies it, before that
 * step advances; inputs are in the order they were applied. `end` is the
 * last tick stepped. Checks are taken at tick 0 right after create (its
 * window holds create's events as [0, event]) and after every
 * CHECK_EVERY-th step, each window holding the [tick, event] pairs raised
 * in (previous check, tick].
 */
export interface InputLog<A = Json, O = Json> {
  readonly header: InputLogHeader<O>;
  readonly inputs: readonly (readonly [tick: number, action: A])[];
  readonly end: number;
  readonly checks: readonly Check[];
}

/** What the Runner tells a log as it plays: every action it applies, every tick it steps. */
export interface InputLogWriter<A> {
  /** `action` is applied in step `tick` (called in apply order). */
  input(tick: number, action: A): void;
  /** Step `tick` is done; `events` are the ones it raised. */
  stepped(tick: number, s: unknown, events: readonly unknown[]): void;
}

/** The parts of a SimDef a log header needs; any SimDef has them. */
export interface LogSource {
  readonly id: GameId;
  readonly rules: number;
  readonly hz: number;
  readonly hash?: HashOptions;
}

/**
 * Takes the checks of InputLog format 1 as a run steps; the recorder and
 * replay share it, so both window and hash events the same way.
 */
export class CheckTaker {
  private window: (readonly [number, unknown])[] = [];
  private readonly hash: HashOptions;

  constructor(hash: HashOptions = {}) {
    this.hash = hash;
  }

  /** The tick 0 check, over the state create made and the events it raised. */
  begin(s: unknown, created: readonly unknown[]): Check {
    this.collect(0, created);
    return this.take(0, s);
  }

  /** Adds step `tick`'s events to the window; the check when `tick` is due one. */
  stepped(tick: number, s: unknown, events: readonly unknown[]): Check | null {
    this.collect(tick, events);
    return tick % CHECK_EVERY === 0 ? this.take(tick, s) : null;
  }

  private collect(tick: number, events: readonly unknown[]): void {
    for (const event of events) this.window.push([tick, event]);
  }

  private take(tick: number, s: unknown): Check {
    const check: Check = [
      tick,
      stateHash(s, this.hash),
      eventHash(this.window, this.hash),
    ];
    this.window = [];
    return check;
  }
}

/**
 * Records a live run as an InputLog: hand it to the Runner as `log`, read
 * it back with log(). Built right after `sim.create`, from the state and
 * the events create raised, so it takes the tick 0 check. Options must be
 * JSON data (they are hashed once here, which throws StateShapeError
 * otherwise); actions and events must be too, and must not change after
 * they are logged.
 */
export class InputLogRecorder<A, O = Json> implements InputLogWriter<A> {
  private readonly header: InputLogHeader<O>;
  private readonly inputs: (readonly [number, A])[] = [];
  private readonly checks: Check[] = [];
  private readonly taker: CheckTaker;
  private end = 0;

  constructor(
    sim: LogSource,
    options: O,
    s: unknown,
    created: readonly unknown[],
    engine: Readonly<Record<string, string>> = {},
  ) {
    stateHash(options, sim.hash);
    this.header = {
      format: 1,
      game: sim.id,
      rules: sim.rules,
      hz: sim.hz,
      options,
      engine: { ...engine },
    };
    this.taker = new CheckTaker(sim.hash);
    this.checks.push(this.taker.begin(s, created));
  }

  /** Records that `action` is applied in step `tick`. */
  input(tick: number, action: A): void {
    this.inputs.push([tick, action]);
  }

  /** Records step `tick`, taking its check when one is due. */
  stepped(tick: number, s: unknown, events: readonly unknown[]): void {
    this.end = tick;
    const check = this.taker.stepped(tick, s, events);
    if (check !== null) this.checks.push(check);
  }

  /** The log so far, ending at the last tick stepped. */
  log(): InputLog<A, O> {
    return {
      header: this.header,
      inputs: [...this.inputs],
      end: this.end,
      checks: [...this.checks],
    };
  }
}
