import { DEMOLITION_TARGETS, type Demolition } from '../sim/types/demolition';

/** A prior time stays attached to the arrangement and rules under which it was earned. */
export type DemolitionTime = Readonly<
  Pick<Demolition, 'target' | 'lap' | 'ticks'> & { rules: number }
>;

function whole(n: unknown, minimum: number): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= minimum;
}

function record(raw: unknown): DemolitionTime[] {
  if (typeof raw !== 'object' || raw === null) return [];
  const prop: unknown = Reflect.get(raw, 'target');
  const target = DEMOLITION_TARGETS.find((value) => value === prop);
  const lap: unknown = Reflect.get(raw, 'lap');
  const ticks: unknown = Reflect.get(raw, 'ticks');
  const rules: unknown = Reflect.get(raw, 'rules');
  if (!target || !whole(lap, 0) || !whole(ticks, 1) || !whole(rules, 1))
    return [];
  return [{ target, lap, ticks, rules }];
}

function key(time: DemolitionTime) {
  return `${time.rules}/${time.target}/${time.lap}`;
}

/** Keep only the shortest comparable times, retaining the original collection on a tie. */
export function mergeDemolitionTimes(
  current: readonly DemolitionTime[] | undefined,
  times: readonly DemolitionTime[],
) {
  if (!times.length) return current;
  const best = new Map(current?.map((time) => [key(time), time]));
  let changed = false;
  for (const time of times) {
    const slot = key(time);
    const previous = best.get(slot);
    if (previous && previous.ticks <= time.ticks) continue;
    best.set(slot, time);
    changed = true;
  }
  return changed ? [...best.values()] : current;
}

/** Old envelopes and players who have never finished a prop have no records. */
export function readDemolitionTimes(source: object) {
  const rows: unknown = Reflect.get(source, 'demolition');
  if (!Array.isArray(rows)) return {};
  const demolition = mergeDemolitionTimes(undefined, rows.flatMap(record));
  return demolition ? { demolition } : {};
}
