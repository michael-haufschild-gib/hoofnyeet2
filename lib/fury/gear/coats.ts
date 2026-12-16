import { PONIES, type PonyId } from '../../game/catalogue/cosmetics';

/** Levels the pony gets out of one coat before the stains force a change. */
const WEAR = 3;

/** The coat the pony wears at a route stop: a fresh one every third level. */
export function coatAt(stop: number): PonyId {
  const turn = Math.floor(Math.max(0, stop) / WEAR) % PONIES.length;
  return PONIES[turn]?.id ?? 'buttercup';
}
