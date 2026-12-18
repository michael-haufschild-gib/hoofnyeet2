import type { SpecialAttack, SpecialId } from '../types/special';
import type { Enemy, FuryState } from '../types/types';
import { wound } from './blast';
import { nextSpecial, specialReady } from './charge';
import { kickable } from './kick';
import { bystander } from './slay';

/** Durations in simulation steps. All three start hitting on the press. */
export const SPECIAL_TICKS: Readonly<Record<SpecialId, number>> = {
  quake: 84,
  dung: 114,
  copter: 156,
};

/** Radius of each rolling dung ball's catch, around its centre. */
const BALL = 53;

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
  s.meter.special = { id, startTick: s.step, atHit: s.tally.hits, caught: [] };
  s.events.push({ type: 'special', stage: 'fire', id });
}

function inRange(s: FuryState, e: Enemy, id: SpecialId, reach: number) {
  if (e.crossed || bystander(e) || e.path.type === 'arc') return false;
  if (e.kind === 'boss' && !kickable(s, e, e.side)) return false;
  if (id === 'dung') return Math.abs(e.d - reach) <= BALL;
  return e.d <= reach;
}

function clobber(s: FuryState, attack: SpecialAttack, e: Enemy) {
  if (attack.caught.length === 0) {
    const uses = (s.tally.lastSpecial?.uses ?? 0) + 1;
    s.tally.lastSpecial = { atHit: attack.atHit, uses };
  }
  const { uid, side, x, y, kind } = e;
  attack.caught.push(uid);
  s.events.push({
    type: 'hit',
    source: 'special',
    uid,
    side,
    x,
    y,
    kind,
    grade: 'good',
  });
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

function finish(s: FuryState, attack: SpecialAttack) {
  delete s.meter.special;
  if (attack.caught.length > 0 && specialReady(s))
    s.events.push({ type: 'special', stage: 'ready', id: nextSpecial(s) });
}

/** A move that found only air ends with its charge untouched. */
export function stepSpecial(s: FuryState) {
  const attack = s.meter.special;
  if (!attack) return;
  const t = (s.step - attack.startTick) / SPECIAL_TICKS[attack.id];
  if (t >= 1) return finish(s, attack);
  const reach = specialReach(attack.id, t);
  // A hit can splice just this victim out of the live roster.
  for (let i = s.enemies.length - 1; i >= 0; i -= 1) {
    const e = s.enemies[i];
    if (!e || !inRange(s, e, attack.id, reach)) continue;
    if (!attack.caught.includes(e.uid)) clobber(s, attack, e);
  }
}
