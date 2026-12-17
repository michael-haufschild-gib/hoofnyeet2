/**
 * Goldens: an InputLog kept with the summary its run ended on, replayed to
 * prove the sim still reaches both; and, when two runs part, the first tick
 * where they do and the first state path that differs.
 */

import {
  CHECK_EVERY,
  eventHash,
  type HashOptions,
  type InputLog,
  type Mismatch,
  replay,
  type SimDef,
  type SummaryValue,
  stateHash,
} from '../../core/src/index.ts';
import { statePath } from './state-path.ts';

/** A recorded run and the summary its replay must end on. */
export interface Golden<A, O> extends InputLog<A, O> {
  readonly summary: Readonly<Record<string, SummaryValue>>;
}

/**
 * The summary fields whose values differ, each as [before, after]; a field
 * only one side has reads undefined on the other.
 */
export type SummaryDiff = Readonly<
  Record<
    string,
    readonly [before: SummaryValue | undefined, after: SummaryValue | undefined]
  >
>;

/** What checkGolden found. */
export interface GoldenCheck {
  /** One line per disagreement, then an [AGENT FIX] line; empty when the golden holds. */
  readonly problems: readonly string[];
  /** The first check where the replay parts from the log (CHECK_EVERY-tick resolution). */
  readonly mismatch: Mismatch | null;
  /** The exact first tick and state path, when a reference sim was given and they part. */
  readonly first: Mismatch | null;
  /** Golden summary against the replay's. */
  readonly summary: SummaryDiff;
}

const FIX =
  '[AGENT FIX]: an unintended drift is a determinism bug: find its first bad tick with divergence(reference, sim, log) from @kiln/testkit and fix it there. ' +
  "An intended outcome change bumps the sim's rules to the next value in tooling/gates/approved-rules.json, alone in its commit, and re-records with `pnpm golden:update`. Never edit a golden by hand.";

/**
 * Field by field, how summary `after` differs from `before` (number lists
 * compare element by element); empty when they are equal.
 */
export function summaryDiff(
  before: Readonly<Record<string, SummaryValue>>,
  after: Readonly<Record<string, SummaryValue>>,
): SummaryDiff {
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const diff: Record<
    string,
    readonly [SummaryValue | undefined, SummaryValue | undefined]
  > = {};
  for (const field of fields.sort()) {
    const was = before[field];
    const now = after[field];
    if (statePath(was, now) !== null) diff[field] = [was, now];
  }
  return diff;
}

/**
 * Replays `golden` through `sim` and reports every way it disagrees: a log
 * of another game or rate, a rules value other than the sim's, the first
 * check that drifts, and each summary field that moved. With
 * `o.reference` (the build the golden was recorded with), a drift is also
 * located exactly: `first` holds the first tick and state path where the
 * two builds part on the golden's inputs.
 */
export function checkGolden<S, A, E extends { readonly type: string }, O>(
  sim: SimDef<S, A, E, O>,
  golden: Golden<A, O>,
  o: { readonly reference?: SimDef<S, A, E, O> } = {},
): GoldenCheck {
  const { header } = golden;
  if (header.format !== 1 || header.game !== sim.id || header.hz !== sim.hz) {
    const problems = [
      `not a ${sim.id} InputLog format 1 at ${sim.hz} Hz: ${header.game} format ${String(header.format)} at ${header.hz} Hz`,
      FIX,
    ];
    return { problems, mismatch: null, first: null, summary: {} };
  }
  const problems: string[] = [];
  if (header.rules !== sim.rules)
    problems.push(
      `recorded at rules ${header.rules}; the sim is at rules ${sim.rules}`,
    );
  const run = replay(sim, golden);
  if (run.mismatch !== null) problems.push(drift(run.mismatch, golden.end));
  const summary = summaryDiff(golden.summary, run.summary);
  for (const [field, [was, now]] of Object.entries(summary))
    problems.push(
      `summary.${field}: golden ${JSON.stringify(was)}, replay ${JSON.stringify(now)}`,
    );
  const first =
    run.mismatch !== null && o.reference !== undefined
      ? divergence(o.reference, sim, golden)
      : null;
  if (problems.length > 0) problems.push(FIX);
  return { problems, mismatch: run.mismatch, first, summary };
}

function drift(mismatch: Mismatch, end: number): string {
  if (mismatch.kind !== 'checks')
    return `${mismatch.kind} drifts at the check of tick ${mismatch.tick}`;
  const last = Math.floor(end / CHECK_EVERY) * CHECK_EVERY;
  return `checks are not at ticks 0, ${CHECK_EVERY}, ..., ${last}: first difference at tick ${mismatch.tick}`;
}

/**
 * Steps `left` and `right` side by side on `log`'s options and inputs and
 * returns the first tick where they part: 'state' with the first differing
 * path (see statePath), or 'events' when the states agree but the tick's
 * events do not. Null when they agree through log.end. Give it one sim
 * twice to expose hidden state (a module-level counter, a cache), or a
 * reference build and the current one to pin a drift the log's checks
 * place only within CHECK_EVERY ticks. Hashes with `left.hash`.
 */
export function divergence<S, A, E extends { readonly type: string }, O>(
  left: SimDef<S, A, E, O>,
  right: SimDef<S, A, E, O>,
  log: InputLog<A, O>,
): Mismatch | null {
  const a = new Side(left, log.header.options);
  const b = new Side(right, log.header.options);
  const hash = left.hash ?? {};
  const actions: A[] = [];
  let next = 0;
  for (let tick = 0; tick <= log.end; tick += 1) {
    if (tick > 0) {
      next = actionsAt(log, next, tick, actions);
      a.step(actions);
      b.step(actions);
    }
    const parted = parting(a, b, tick, hash);
    if (parted !== null) return parted;
  }
  if (next < log.inputs.length)
    throw new Error(
      `[AGENT FIX]: input ${next} of this log is out of order or past end ${log.end}; divergence() steps logs recorded by playSim or the Runner, unedited.`,
    );
  return null;
}

/** Fills `actions` with the inputs of `tick` from index `next`; returns the index after them. */
function actionsAt<A>(
  log: InputLog<A, unknown>,
  next: number,
  tick: number,
  actions: A[],
): number {
  let at = next;
  actions.length = 0;
  for (
    let input = log.inputs[at];
    input?.[0] === tick;
    input = log.inputs[at]
  ) {
    actions.push(input[1]);
    at += 1;
  }
  return at;
}

/** How the two sides differ after `tick`, or null when they agree. */
function parting<S, A, E extends { readonly type: string }, O>(
  a: Side<S, A, E, O>,
  b: Side<S, A, E, O>,
  tick: number,
  hash: HashOptions,
): Mismatch | null {
  if (stateHash(a.state, hash) !== stateHash(b.state, hash))
    return { tick, kind: 'state', path: statePath(a.state, b.state) ?? '$' };
  if (eventHash(a.out, hash) !== eventHash(b.out, hash))
    return { tick, kind: 'events' };
  return null;
}

/** One of the two runs divergence steps: its sim, state and last tick's events. */
class Side<S, A, E extends { readonly type: string }, O> {
  readonly out: E[] = [];
  readonly state: S;
  private readonly sim: SimDef<S, A, E, O>;

  constructor(sim: SimDef<S, A, E, O>, options: O) {
    this.sim = sim;
    this.state = sim.create(options, this.out);
  }

  step(actions: readonly A[]): void {
    this.out.length = 0;
    this.sim.step(this.state, actions, this.out);
  }
}
