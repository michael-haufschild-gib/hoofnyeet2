import { STEP } from './tuning';
import { retryTicks } from './types/career';
import type { FuryState } from './types/types';

const SECOND = Math.round(1 / STEP);
const COUNT = 3 * SECOND;

/** A fresh load keeps only the unplayed opening. Preserve the beat grid relative to GO. */
export function countInRetry(s: FuryState, again: boolean, restarted?: number) {
  const { tries, pending, clock } = s.checkpoint;
  if (!tries) return;
  const full = retryTicks(s.stop);
  const owed = typeof pending === 'number' ? pending : again ? full : 0;
  const spent =
    restarted === undefined
      ? 0
      : Math.max(0, restarted - (clock?.runTicks ?? 0));
  if (owed <= spent) return;
  s.goTick = owed - spent;
  s.levelStep = COUNT + s.goTick - full;
  // A final fraction of the count may be shorter than the original reveal.
  s.since = Math.min(0, s.levelStep * STEP);
  for (const gadget of s.gadgets) gadget.next += s.levelStep * STEP;
}

/** Pre-GO taps must reach neither the combat queue nor anticipatory poses. */
export function retryWaiting(s: FuryState) {
  return s.goTick !== undefined && s.step < s.goTick;
}

/** A whole second for each number and half a second of live play under GO. */
export function countdownDigit(left: number) {
  if (left > COUNT || left <= -SECOND / 2) return null;
  return Math.max(0, Math.ceil(left / SECOND));
}

/** Retries may resume in the middle of a number. */
export function retryNumber(s: FuryState) {
  return s.goTick === undefined ? null : countdownDigit(s.goTick - s.step);
}
