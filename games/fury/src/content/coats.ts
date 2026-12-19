import { PONIES, type PonyId } from './ponies';

/** Levels the pony gets out of one coat before the stains force a change. */
const WEAR = 3;

/** The coat the pony wears at a route stop: a fresh one every third level. */
export function coatAt(stop: number): PonyId {
  const turn = Math.floor(Math.max(0, stop) / WEAR) % PONIES.length;
  return PONIES[turn]?.id ?? 'buttercup';
}

const LOSSES = ['doughnut', 'dizzy', 'cool'] as const;

/** A record gets the cup. Later deaths rotate through the three other gags. */
export function resultPose(fresh: boolean, deaths: number) {
  return fresh ? 'cup' : (LOSSES[deaths % LOSSES.length] ?? 'dizzy');
}

/** The record pose or one of the three bad endings for the current pony. */
export function resultPicture(stop: number, fresh: boolean, deaths: number) {
  const coat = coatAt(stop);
  const prefix = coat === 'buttercup' ? '' : coat + '-';
  const face = resultPose(fresh, deaths);
  return '/arcade/curtain-' + prefix + face + '.webp';
}
