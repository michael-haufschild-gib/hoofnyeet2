import { random } from '../../game/content';

/**
 * Ways a level gets worse. The first has none and every second one after it
 * adds one more, so a long run ends up with all of them at once.
 */
export const MUTATORS = [
  {
    id: 'volatile',
    name: 'HIGHLY FLAMMABLE',
    blurb: 'EVERYONE EXPLODES A LITTLE',
  },
  { id: 'tiny', name: 'TINY TERRORS', blurb: 'SMALL. FAST. BITEY.' },
  { id: 'moon', name: 'LOW GRAVITY', blurb: 'BODIES TAKE THEIR TIME' },
  { id: 'twins', name: 'BUY ONE GET ONE', blurb: 'THEY BROUGHT A FRIEND' },
  { id: 'giants', name: 'BIG BOYS', blurb: 'SOME OF THEM ATE THE OTHERS' },
  { id: 'dark', name: 'LIGHTS OUT', blurb: 'WHO TURNED OFF THE SUN' },
  { id: 'plague', name: 'BIBLICAL WEATHER', blurb: 'FROGS. HERRING. HATS.' },
  { id: 'hasty', name: 'ESPRESSO', blurb: 'EVERYTHING IS FASTER NOW' },
  {
    id: 'ghosts',
    name: 'UNFINISHED BUSINESS',
    blurb: 'THE DEAD WANT A REMATCH',
  },
] as const;

/** Key of one mutator. */
export type MutatorId = (typeof MUTATORS)[number]['id'];

/** Mutators that only make a mess, which alternate with the ones that bite. */
const GENTLE: readonly MutatorId[] = ['volatile', 'moon', 'giants', 'plague'];

/** A copy of `list` in an order drawn from `roll`. */
export function shuffled<T>(list: readonly T[], roll: () => number) {
  const pool = [...list];
  const order: T[] = [];
  while (pool.length > 0) {
    const [pick] = pool.splice(Math.floor(roll() * pool.length), 1);
    if (pick) order.push(pick);
  }
  return order;
}

/** The order a run meets its mutators in, gentle and harsh ones in turn. */
function mutatorOrder(seed: number) {
  const roll = random(seed * 31 + 77);
  const ids = MUTATORS.map((entry) => entry.id);
  const gentle = shuffled(GENTLE, roll);
  const harsh = shuffled(
    ids.filter((id) => !GENTLE.includes(id)),
    roll,
  );
  const order: MutatorId[] = [];
  while (gentle.length + harsh.length > 0) {
    const kind = gentle.shift();
    if (kind) order.push(kind);
    const cruel = harsh.shift();
    if (cruel) order.push(cruel);
  }
  return order;
}

/** Stops in a lap of the tour. Each lap ends with the death of a sun. */
const LAP = 12;

/**
 * The mutators in force at a route stop. The first level of a new lap is
 * played in the dark, whatever else: somebody has just killed the sun.
 */
export function mutatorsAt(seed: number, stop: number): MutatorId[] {
  const muts = mutatorOrder(seed).slice(0, Math.ceil(Math.max(0, stop) / 2));
  if (stop > 0 && stop % LAP === 0 && !muts.includes('dark')) muts.push('dark');
  return muts;
}

/** The catalogue entry behind a mutator id. */
export function mutatorDef(id: MutatorId) {
  return MUTATORS.find((entry) => entry.id === id) ?? MUTATORS[0];
}
