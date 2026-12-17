/**
 * Sweeps: one sim played headlessly over many seeds, each summary field
 * reduced to a mean with a seeded bootstrap confidence interval, so a
 * balance change can be told apart from noise.
 */

import {
  hashSeed,
  random,
  type SimDef,
  type SummaryValue,
} from '../../core/src/index.ts';
import { playSim, type SimBot } from './play.ts';

/** A mean over `n` values with its bootstrap confidence interval [lo, hi]. */
export interface Estimate {
  readonly n: number;
  readonly mean: number;
  readonly lo: number;
  readonly hi: number;
}

/** How bootstrap resamples. */
export interface BootstrapOptions {
  /** Resampled means drawn; default 1000. */
  readonly resamples?: number;
  /** Two-sided confidence of [lo, hi]; default 0.95. */
  readonly confidence?: number;
}

/** The options with their defaults; throws [AGENT FIX] for values outside their range. */
function resampling(o: BootstrapOptions): { resamples: number; tail: number } {
  const resamples = o.resamples ?? 1000;
  const confidence = o.confidence ?? 0.95;
  if (!Number.isSafeInteger(resamples) || resamples < 1)
    throw new RangeError(
      `[AGENT FIX]: bootstrap resamples must be a positive integer, not ${resamples}.`,
    );
  if (!(confidence > 0 && confidence < 1))
    throw new RangeError(
      `[AGENT FIX]: bootstrap confidence must lie strictly between 0 and 1, not ${confidence}.`,
    );
  return { resamples, tail: (1 - confidence) / 2 };
}

/** `resamples` means of values.length draws with replacement, sorted. */
function resampledMeans(
  values: readonly number[],
  key: string,
  resamples: number,
): number[] {
  const n = values.length;
  const roll = random(hashSeed(key));
  const means: number[] = [];
  for (let b = 0; b < resamples; b += 1) {
    let sum = 0;
    for (let i = 0; i < n; i += 1) sum += values[Math.floor(roll() * n)] ?? 0;
    means.push(sum / n);
  }
  return means.sort((x, y) => x - y);
}

/**
 * The mean of `values` and its percentile bootstrap interval: `resamples`
 * means of n draws with replacement, sorted, cut at (1 - confidence) / 2 on
 * each side. The draws come from @kiln/core#random seeded with
 * hashSeed(key), so the same values and key give the same interval
 * everywhere. Null for no values.
 */
export function bootstrap(
  values: readonly number[],
  key: string,
  o: BootstrapOptions = {},
): Estimate | null {
  const { resamples, tail } = resampling(o);
  const n = values.length;
  if (n === 0) return null;
  const means = resampledMeans(values, key, resamples);
  const lo = means[Math.floor(resamples * tail)] ?? Number.NaN;
  const hi = means[Math.ceil(resamples * (1 - tail)) - 1] ?? Number.NaN;
  return { n, mean: values.reduce((x, y) => x + y, 0) / n, lo, hi };
}

/** What sweep plays: one run per seed, built from the seed. */
export interface SweepSpec<S, A, E, O> extends BootstrapOptions {
  readonly seeds: readonly number[];
  /** sim.create's options for a seed. */
  readonly options: (seed: number) => O;
  /** A fresh bot for a seed (a bot may keep its own seeded stream). */
  readonly bot: (seed: number) => SimBot<S, A>;
  readonly until?: (s: S, tick: number, events: readonly E[]) => boolean;
  readonly maxTicks: number;
}

/** One seed's run. */
export interface SweepRun {
  readonly seed: number;
  readonly summary: Readonly<Record<string, SummaryValue>>;
  readonly ended: 'until' | 'maxTicks';
}

/** Every run of a sweep and its estimates. */
export interface SweepResult {
  readonly runs: readonly SweepRun[];
  /** Per summary field that is a number in every run: its mean and interval. */
  readonly stats: Readonly<Record<string, Estimate>>;
  /** The share of runs whose `until` held (a clear rate, say), as an estimate. */
  readonly reached: Estimate | null;
}

/**
 * Plays `sim` once per seed with playSim and estimates every numeric summary
 * field over the runs (bootstrap keyed `<sim id>:<field>`, so a sweep is
 * reproducible), plus the share of runs that reached `until`.
 */
export function sweep<S, A, E extends { readonly type: string }, O>(
  sim: SimDef<S, A, E, O>,
  spec: SweepSpec<S, A, E, O>,
): SweepResult {
  const runs = spec.seeds.map((seed): SweepRun => {
    const played = playSim(sim, {
      options: spec.options(seed),
      bot: spec.bot(seed),
      until: spec.until,
      maxTicks: spec.maxTicks,
    });
    return { seed, summary: played.summary, ended: played.ended };
  });
  const stats: Record<string, Estimate> = {};
  for (const field of numericFields(runs)) {
    const values = runs.map((run) => numberAt(run.summary, field));
    const estimate = bootstrap(values, `${sim.id}:${field}`, spec);
    if (estimate !== null) stats[field] = estimate;
  }
  const hits = runs.map((run) => (run.ended === 'until' ? 1 : 0));
  return { runs, stats, reached: bootstrap(hits, `${sim.id}:reached`, spec) };
}

/** Summary fields that hold a number in every run, sorted. */
function numericFields(runs: readonly SweepRun[]): string[] {
  const first = runs[0];
  if (first === undefined) return [];
  return Object.keys(first.summary)
    .filter((field) =>
      runs.every((run) => typeof run.summary[field] === 'number'),
    )
    .sort();
}

function numberAt(
  summary: Readonly<Record<string, SummaryValue>>,
  field: string,
): number {
  const value = summary[field];
  return typeof value === 'number' ? value : Number.NaN;
}
