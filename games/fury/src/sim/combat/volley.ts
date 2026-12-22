import { settleRampart, strikeRampart } from '../chart/rampart';
import { stepGadgets } from '../gear/gadgets';
import { LESSON_STOPS } from '../tuning';
import type { FuryState } from '../types/types';
import { takeButton, pressedLeg, finishPress, soloDung } from './buttons';
import { bossFightOver } from './blast';
import { stepContacts } from './contact';
import {
  primeDetonation,
  launchDetonation,
  stepDetonation,
} from './detonation';
import { dungStance } from './carry';
import { kickable, releaseWaitingTaps, resolveTap } from './kick';
import { stepMissiles } from './missiles';
import { stepScripts } from './scripts';
import { igniteRage, rampage } from './slay';
import { powerAvailable } from '../types/footwork';
import {
  expireSpecial,
  refundSpecial,
  settleLaunch,
  stepSpecial,
} from './special';
import { stepSuper } from './supers';
import { stepWind } from './venue';
import { splitWheel } from './wheel';

function firstChance(s: FuryState) {
  if (s.wave > 0 || s.tally.kills > s.checkpoint.tally.kills) return true;
  // Insurance makes a miss profitable as soon as anyone is on stage.
  for (const e of s.enemies)
    if (s.mods.whiffPay > 0 || (e.kind !== 'vip' && kickable(s, e, e.side)))
      return true;
  return false;
}

/** Judge either leg from the first opportunity, before a queued swing can remove it. */
function judgeOpening(s: FuryState) {
  if (s.stop >= LESSON_STOPS || typeof s.judgedFrom === 'number') return;
  if (firstChance(s)) s.judgedFrom = s.tally.whiffs;
  else s.judgedFrom ??= 'practice';
}

function openingPress(s: FuryState, button: FuryState['inbox'][number]) {
  if (!s.meter.opening) return false;
  if (s.phase !== 'wave' && s.phase !== 'boss' && s.phase !== 'lull')
    return false;
  if (pressedLeg(button)) return true;
  if (button === 'cancel' || button === 'sUp') return false;
  const key = typeof button === 'object' ? button.key : button;
  if (key === 'P') return powerAvailable(s.stop);
  return s.meter.solo?.kind === 'gold' || s.meter.solo?.kind === 'command';
}

function drainInbox(s: FuryState) {
  const primed = primeDetonation(s);
  releaseWaitingTaps(s);
  if (!s.inbox.length && !s.meter.solo) return;
  const hits = s.tally.hits;
  const covered = dungStance(s) !== undefined;
  const previousKickAt = s.pony.lastKick.at;
  // A reserved S cannot erase a target before both hooves have landed.
  for (const button of s.inbox) {
    takeButton(s, button);
    if (openingPress(s, button)) {
      delete s.meter.opening;
      igniteRage(s);
    }
    const side = pressedLeg(button);
    if (side) resolveTap(s, side, previousKickAt, covered || soloDung(s));
  }
  s.inbox.length = 0;
  finishPress(s);
  if (primed && s.tally.hits > hits) launchDetonation(s);
}

function settleRampage(s: FuryState) {
  if (s.meter.until === 0 || s.meter.opening || rampage(s)) return;
  s.meter.until = 0;
  s.events.push({ type: 'rampage', on: false });
  splitWheel(s);
}

// The winning volley may still need the reach it unlocked. Once every
// contact has settled, keep a brand new bar for the next playable wave.
function bankKnockout(s: FuryState, from: number) {
  s.meter.rage = 1;
  s.meter.until = 0;
  s.meter.stretch = 0;
  delete s.meter.passenger;
  // Retract only the unused opening cue from this volley.
  for (let i = from; i < s.events.length; i++) {
    const ev = s.events[i];
    if (ev?.type !== 'rampage' || !ev.on) continue;
    s.events.splice(i, 1);
    break;
  }
}

/** Close the input and collision windows together, before a defeated boss can dismiss the crowd. */
export function resolveCombat(s: FuryState) {
  const from =
    s.phase === 'boss' && !s.meter.opening && !rampage(s)
      ? s.events.length
      : undefined;
  const attacks = s.events.length;
  expireSpecial(s);
  judgeOpening(s);
  drainInbox(s);
  stepSpecial(s);
  stepSuper(s);
  stepMissiles(s);
  stepGadgets(s);
  stepScripts(s);
  stepDetonation(s);
  if (s.rampart) strikeRampart(s, attacks);
  const contacts = s.events.length;
  stepContacts(s);
  if (s.rampart) settleRampart(s, contacts);
  if (s.wind) stepWind(s);
  settleRampage(s);
  settleLaunch(s);
  refundSpecial(s);
  if (from !== undefined && rampage(s) && bossFightOver(s))
    bankKnockout(s, from);
}
