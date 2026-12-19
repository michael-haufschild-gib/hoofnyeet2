import { LESSON_STOPS, STEP } from './tuning';
import type { FuryState } from './types/types';

const SECOND = Math.round(1 / STEP);
const COUNT = 3 * SECOND;

/** The world gets its ordinary opening before the first number. */
export function revealSeconds(stop: number) {
  return stop < LESSON_STOPS ? 1.2 : 0.55;
}

/** Delay level-relative draws and machinery, never the run clock. */
export function countInRetry(s: FuryState) {
  s.goTick = COUNT + Math.round(revealSeconds(s.stop) / STEP);
  s.levelStep = COUNT;
  for (const gadget of s.gadgets) gadget.next += COUNT * STEP;
}

/** Pre-GO taps must reach neither the combat queue nor anticipatory poses. */
export function retryWaiting(s: FuryState) {
  return s.goTick !== undefined && s.step < s.goTick;
}

/** A whole second for each number and half a second of live play under GO. */
export function retryNumber(s: FuryState) {
  if (s.goTick === undefined) return null;
  const left = s.goTick - s.step;
  if (left > COUNT || left <= -SECOND / 2) return null;
  return Math.max(0, Math.ceil(left / SECOND));
}
