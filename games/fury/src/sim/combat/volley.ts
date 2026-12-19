import { stepGadgets } from '../gear/gadgets';
import type { FuryState } from '../types/types';
import { stepContacts } from './contact';
import { nextSpecial, specialReady } from './charge';
import {
  primeDetonation,
  launchDetonation,
  stepDetonation,
} from './detonation';
import { releaseWaitingTaps, resolveTap } from './kick';
import { stepMissiles } from './missiles';
import { stepScripts } from './scripts';
import { rampage } from './slay';
import {
  expireSpecial,
  fireSpecial,
  refundSpecial,
  settleLaunch,
  stepSpecial,
} from './special';
import { stepSuper } from './supers';
import { stepWind } from './venue';
import { splitWheel } from './wheel';

function drainInbox(s: FuryState) {
  const primed = primeDetonation(s);
  releaseWaitingTaps(s);
  if (s.inbox.length === 0) return;
  const hits = s.tally.hits;
  // Check the bank in input order, but let both hooves resolve the last
  // target before a provisional cast can alter a grade or strip a tin hat.
  let reserved: number | undefined;
  let covered = s.meter.special?.id === 'dung';
  // Spare Eyes judges both fresh presses against the same recovery.
  const previousKickAt = s.pony.lastKick.at;
  for (const button of s.inbox) {
    if (button !== 'S') resolveTap(s, button, previousKickAt, covered);
    else if (reserved === undefined && specialReady(s)) {
      reserved = s.tally.hits;
      covered = nextSpecial(s) === 'dung';
    }
  }
  s.inbox.length = 0;
  if (reserved !== undefined) fireSpecial(s, reserved);
  if (primed && s.tally.hits > hits) launchDetonation(s);
}

function settleRampage(s: FuryState) {
  if (s.meter.until === 0 || rampage(s)) return;
  s.meter.until = 0;
  s.events.push({ type: 'rampage', on: false });
  splitWheel(s);
}

/** Close the input and collision windows together, before a defeated boss can dismiss the crowd. */
export function resolveCombat(s: FuryState) {
  expireSpecial(s);
  drainInbox(s);
  stepSpecial(s);
  stepSuper(s);
  stepMissiles(s);
  stepGadgets(s);
  stepScripts(s);
  stepDetonation(s);
  stepContacts(s);
  if (s.wind) stepWind(s);
  settleRampage(s);
  settleLaunch(s);
  refundSpecial(s);
}
