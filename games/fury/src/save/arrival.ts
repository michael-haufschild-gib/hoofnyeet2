import { isRampagePassenger, longestOpening } from '../sim/types/arrival';
import type { Checkpoint, Side } from '../sim/types/types';

function counter(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function unfinished(value: unknown, run: Checkpoint): Side[] | undefined {
  if (!Array.isArray(value) || !value.length || value.length > 8) return;
  if (value.length > run.tally.combo) return;
  if (value.length > run.tally.perfects && !run.perks.includes('feather'))
    return;
  const tape: Side[] = [];
  for (const side of value) {
    if (side !== 1 && side !== -1) return;
    tape.push(side);
  }
  return tape;
}

// Versions 17–19 could bank up to one extra second, or 1.5 with Disco.
function readRampage(value: unknown, run: Checkpoint, legacy: boolean) {
  if (!value || typeof value !== 'object' || run.rage) return;
  const ticks: unknown = Reflect.get(value, 'ticks');
  const stretch: unknown = Reflect.get(value, 'stretch');
  if (!counter(stretch) || stretch > run.tally.hits || !counter(ticks)) return;
  const cap = longestOpening(run.perks, stretch);
  const allowed = legacy ? longestOpening(run.perks, stretch, 9) : cap;
  if (!ticks || ticks > allowed) return;
  const saved = { ticks: Math.min(ticks, cap), stretch };
  const passenger: unknown = Reflect.get(value, 'passenger');
  if (passenger === undefined) return saved;
  if (isRampagePassenger(passenger)) return { ...saved, passenger };
  return;
}

/** Read only what a won stop could carry onto the next opening. */
export function readFuryArrival(
  run: Checkpoint,
  source: object,
  tally: object,
  legacy: boolean,
) {
  const { hits, bosses, bestCombo } = run.tally;
  if (!run.stop || !bosses || !hits || Reflect.get(source, 'tries') !== 0)
    return;
  const combo: unknown = Reflect.get(tally, 'combo');
  if (counter(combo) && combo <= bestCombo && bestCombo <= hits) {
    run.tally.combo = combo;
    const tape = unfinished(Reflect.get(source, 'tape'), run);
    if (tape) run.tape = tape;
  }
  const rampage = readRampage(Reflect.get(source, 'rampage'), run, legacy);
  if (rampage) run.rampage = rampage;
}
