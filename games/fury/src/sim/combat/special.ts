import type { SpecialAttack, SpecialId } from '../types/special';
import type { Enemy, FuryState } from '../types/types';
import { wound } from './blast';
import { nextSpecial, redeemSpecial, specialReady } from './charge';
import { kickable } from './kick';
import { bystander } from './slay';
import { kickShot } from './strike';
import { CONTACT, STEP } from '../tuning';

/** Durations in simulation steps. All three start hitting on the press. */
export const SPECIAL_TICKS: Readonly<Record<SpecialId, number>> = {
  quake: 84,
  dung: 114,
  copter: 156,
};

/** Radius of each rolling dung ball's catch, around its centre. */
const BALL = 53;
/** Fresh kicks bank toward the next move throughout this last second. */
export const GUARD_TICKS = Math.round(1 / STEP);

/** Distance of the two leading edges from the pony at a fraction of the move. */
export function specialReach(id: SpecialId, t: number) {
  if (id === 'quake') return 115 + 160 * Math.min(1, t * 2);
  if (id === 'dung') return 70 + 183 * (1 - Math.abs(t * 2 - 1));
  // The links straighten over a tenth of a second. Once taut the sweep
  // reaches past Long Legs, still inside the narrowest portrait lane.
  return 224 + 40 * Math.min(1, t * 13);
}

/** Reserves a move without disturbing a kick, leg lock, streak, weapon or Rampage. */
export function fireSpecial(s: FuryState) {
  if (!specialReady(s)) return;
  const id = nextSpecial(s);
  delete s.meter.guard;
  s.meter.special = { id, startTick: s.step, atHit: s.tally.hits, caught: [] };
  s.events.push({ type: 'special', stage: 'fire', id });
}

function inRange(s: FuryState, e: Enemy, id: SpecialId, reach: number) {
  if (e.crossed || bystander(e) || e.path.type === 'arc') return false;
  if (e.kind === 'boss' && !kickable(s, e, e.side)) return false;
  if (id === 'dung') {
    // Give the player the whole perfect window. Counter a missed shot or
    // lunge at the heels, even with both fists at full extension.
    if (e.kind === 'shot' || e.kind === 'boss') return e.d <= CONTACT;
    return e.d <= reach + BALL;
  }
  return e.d <= reach;
}

function clobber(s: FuryState, attack: SpecialAttack, e: Enemy) {
  redeemSpecial(s, attack.atHit);
  const { uid, side, x, y, kind } = e;
  const counter = kind === 'shot' && attack.id === 'dung';
  attack.caught.push(uid);
  s.events.push({
    type: 'hit',
    source: 'special',
    uid,
    side,
    x,
    y,
    kind,
    grade: counter ? 'perfect' : 'good',
  });
  if (counter) return kickShot(s, e, 'perfect', 'special');
  const power = attack.id === 'quake' ? 3 : 2;
  wound(
    s,
    e,
    kind === 'boss' ? 1 : power,
    'special',
    'good',
    attack.caught.length,
  );
}

/** Close both windows before judging taps so the first ordinary miss counts again. */
export function expireSpecial(s: FuryState) {
  const power = s.meter;
  if (power.guard && s.step >= power.guard.untilTick) delete power.guard;
  const move = power.special;
  if (!move || s.step - move.startTick < SPECIAL_TICKS[move.id]) return;
  power.guard = { untilTick: s.step + GUARD_TICKS, atHit: move.atHit };
  delete power.special;
  if (s.tally.lastSpecial?.atHit === move.atHit && specialReady(s))
    s.events.push({ type: 'special', stage: 'ready', id: nextSpecial(s) });
}

/** A move that found only air ends with its charge untouched. */
export function stepSpecial(s: FuryState) {
  const attack = s.meter.special;
  if (!attack) return;
  const t = (s.step - attack.startTick) / SPECIAL_TICKS[attack.id];
  const reach = specialReach(attack.id, t);
  // A returned round can remove its owner too. A repeated ticket is protected by caught.
  for (let i = s.enemies.length - 1; i >= 0; i -= 1) {
    const e = s.enemies[i];
    if (!e || !inRange(s, e, attack.id, reach)) continue;
    if (!attack.caught.includes(e.uid)) clobber(s, attack, e);
  }
}
