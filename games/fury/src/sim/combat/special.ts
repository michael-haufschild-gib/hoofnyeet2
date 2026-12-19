import {
  SPECIAL_COST,
  type SpecialAttack,
  type SpecialId,
} from '../types/special';
import type { Enemy, FuryState } from '../types/types';
import { wound } from './blast';
import {
  nextSpecial,
  oppositionLeft,
  redeemSpecial,
  specialReady,
} from './charge';
import { kickable } from './kick';
import { bystander } from './slay';
import { kickShot } from './strike';
import { CONTACT, STEP } from '../tuning';

/** Durations in simulation steps. All start hitting on the press. */
export const SPECIAL_TICKS: Readonly<Record<SpecialId, number>> = {
  quake: 84,
  dung: 114,
  copter: 156,
  trojan: 144,
  napalm: 162,
  bovine: 156,
  runaway: 120,
  gavel: 150,
  cluck: 132,
};

/** Impact fractions and outer blast radii of the bath duck's chilli bombs. */
export const NAPALM = [
  [0.18, 140],
  [0.46, 222],
  [0.72, 300],
] as const;
/** Impact fractions and distances of the three judges' gavels. */
export const GAVEL = [
  [0.23, 164],
  [0.55, 270],
  [0.805, 340],
] as const;

function stepped(
  t: number,
  radius: number,
  blows: typeof NAPALM | typeof GAVEL,
) {
  for (const [at, d] of blows) {
    if (t < at) break;
    radius = d;
  }
  return radius;
}

function slide(t: number, start: number, end: number) {
  return Math.max(0, Math.min(1, (t - start) / (end - start)));
}

/** Radius of each rolling dung ball's catch, around its centre. */
const BALL = 53;
/** Fresh kicks bank toward the next move throughout this last second. */
export const GUARD_TICKS = Math.round(1 / STEP);

const EDGE: Record<SpecialId, (t: number) => number> = {
  quake: (t) => 115 + 160 * Math.min(1, t * 2),
  dung: (t) => 70 + 183 * (1 - Math.abs(t * 2 - 1)),
  copter: (t) => 224 + 40 * Math.min(1, t * 13),
  trojan: (t) => 98 + 228 * slide(t, 0, 0.72),
  napalm: (t) => stepped(t, 94, NAPALM),
  bovine: (t) => 89 + 221 * slide(t, 0.17, 0.47) - 214 * slide(t, 0.72, 1),
  runaway: (t) => {
    const v = slide(t, 0, 0.7);
    return 102 + 283 * v * v;
  },
  gavel: (t) => stepped(t, 90, GAVEL),
  cluck: (t) => 97 + 165 * slide(t, 0, 0.48) - 141 * slide(t, 0.48, 0.91),
};

/** Distance of the two leading edges from the pony at a fraction of the move. */
export function specialReach(id: SpecialId, t: number) {
  return EDGE[id](t);
}

/** The receipt belongs to the press even when another kick landed on the same tick. */
export function fireSpecial(s: FuryState, atHit: number) {
  if (!oppositionLeft(s)) return;
  const id = nextSpecial(s);
  s.meter.special = { id, startTick: s.step, atHit, caught: [] };
  s.events.push({ type: 'special', stage: 'fire', id });
}

/**
 * A rolling body or an automatic weapon can take the last target on this
 * very tick. Keep any previous cover intact until the launch sticks.
 */
export function settleLaunch(s: FuryState) {
  const move = s.meter.special;
  if (!move || move.startTick !== s.step) return;
  if (s.tally.lastSpecial?.atHit === move.atHit || oppositionLeft(s)) {
    delete s.meter.guard;
    return;
  }
  delete s.meter.special;
  for (let i = s.events.length - 1; i >= 0; i--) {
    const ev = s.events[i];
    if (ev?.type !== 'special' || ev.stage !== 'fire') continue;
    s.events.splice(i, 1);
    return;
  }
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

/** A dry spin cannot restart itself on a vacant lane or replace a pending save. */
function refund(s: FuryState) {
  const waiting = s.meter.refundAtHit;
  if (waiting === undefined) return;
  if (s.phase === 'intro' || s.phase === 'clear') {
    delete s.meter.refundAtHit;
    return;
  }
  const id = nextSpecial(s);
  // A free second try must be able to connect on the press. At the outer
  // edge of a later sweep a receding target can fund another empty attack.
  const reach = specialReach(id, 0);
  if (
    s.tally.hits === waiting &&
    !s.enemies.some((e) => !e.shove && inRange(s, e, id, reach))
  )
    return;
  delete s.meter.refundAtHit;
  if (specialReady(s)) s.events.push({ type: 'special', stage: 'ready', id });
}

function expireCover(s: FuryState) {
  const { guard } = s.meter;
  if (!guard || s.step < guard.untilTick) return;
  delete s.meter.guard;
  if (s.tally.lastSpecial?.atHit === guard.atHit) return;
  if (s.tally.hits - guard.atHit < SPECIAL_COST)
    s.meter.refundAtHit = guard.atHit;
}

/** Close both windows before judging taps so the first ordinary miss counts again. */
export function expireSpecial(s: FuryState) {
  const power = s.meter;
  expireCover(s);
  refund(s);
  const move = power.special;
  if (!move || s.step - move.startTick < SPECIAL_TICKS[move.id]) return;
  power.guard = { untilTick: s.step + GUARD_TICKS, atHit: move.atHit };
  delete power.special;
  if (specialReady(s))
    s.events.push({ type: 'special', stage: 'ready', id: nextSpecial(s) });
}

/** One hit per ticket across the full sweep, including the way back. */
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
