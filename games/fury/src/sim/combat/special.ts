import { ease } from '../../../../../packages/core/src/index';
import {
  FORECAST,
  specialCost,
  type SpecialAttack,
  type SpecialId,
} from '../types/special';
import type { Enemy, FuryState } from '../types/types';
import { commandRestTicks, type FootMark } from '../types/footwork';
import { commandShow } from '../types/command';
import { performCommand, restCommands } from './perform';
import { wound } from './blast';
import {
  nextSpecial,
  oppositionLeft,
  redeemSpecial,
  specialReady,
} from './charge';
import { kickable } from './kick';
import { bystander } from './slay';
import { kickShot, launchDrive } from './strike';
import { CONTACT, REACH } from '../tuning';
import { afterglowTicks, GUARD_TICKS } from './cover';
export { afterglowTicks, bonusCoverTicks, GUARD_TICKS } from './cover';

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
  orbital: 192,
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
  orbital: (t) =>
    86 +
    259 * ease.smoothstep(slide(t, FORECAST.fire, FORECAST.split)) -
    250 * ease.smoothstep(slide(t, FORECAST.hatch, 1)),
};

/** Distance of the two leading edges from the pony at a fraction of the move. */
export function specialReach(id: SpecialId, t: number) {
  return EDGE[id](t);
}

/** The receipt belongs to the press even when another kick landed on the same tick. */
export function fireSpecial(s: FuryState, atHit: number, footwork?: FootMark) {
  if (!oppositionLeft(s)) return;
  const id = nextSpecial(s);
  const mark = footwork ? { footwork } : {};
  const current = s.meter.special;
  if (current && !current.footwork) return;
  if (current) (s.meter.backing ??= []).push(current);
  s.meter.special = {
    id,
    startTick: s.step,
    atHit,
    caught: [],
    ...mark,
  };
  s.events.push({ type: 'special', stage: 'fire', id, ...mark });
}

/**
 * A rolling body or an automatic weapon can take the last target on this
 * very tick. Keep any previous cover intact until the launch sticks.
 */
export function settleLaunch(s: FuryState) {
  const move = s.meter.special;
  if (!move || move.startTick !== s.step) return;
  const paid = move.footwork
    ? move.performed
    : s.tally.lastSpecial?.atHit === move.atHit;
  if (paid || oppositionLeft(s)) {
    register(s, move);
    return;
  }
  releaseLead(s);
  for (let i = s.events.length - 1; i >= 0; i--) {
    const ev = s.events[i];
    if (ev?.type !== 'special' || ev.stage !== 'fire') continue;
    s.events.splice(i, 1);
    return;
  }
}

function register(s: FuryState, move: SpecialAttack) {
  if (move.footwork) {
    const list = (s.meter.resting ??= []);
    list.push({ code: move.footwork.code, ticks: commandRestTicks(s.stop) });
    if (s.meter.guard?.footwork) delete s.meter.guard;
  } else {
    delete s.meter.guard;
    delete s.meter.reserved;
    delete s.meter.refund;
  }
}

function inRange(
  s: FuryState,
  e: Enemy,
  id: SpecialId,
  reach: number,
  counterAt = CONTACT,
) {
  if (e.crossed || bystander(e) || e.path.type === 'arc') return false;
  if (e.kind === 'boss' && !kickable(s, e, e.side)) return false;
  if (id === 'dung') {
    // Give the player the whole perfect window. Counter a missed shot or
    // lunge at the heels, even with both fists at full extension.
    if (e.kind === 'shot' || e.kind === 'boss') return e.d <= counterAt;
    return e.d <= reach + BALL;
  }
  return e.d <= reach;
}

function passenger(s: FuryState, attack: SpecialAttack, e: Enemy) {
  if (e.kind !== 'grunt' && e.kind !== 'runner') return;
  const lane = e.side === -1 ? 'left' : 'right';
  if (attack.drove === 'both' || attack.drove === lane) return;
  attack.drove = attack.drove ? 'both' : lane;
  launchDrive(s, e, attack);
}

function clobber(s: FuryState, attack: SpecialAttack, e: Enemy) {
  redeemSpecial(s, attack);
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
  const killed = wound(
    s,
    e,
    kind === 'boss' ? 1 : power,
    'special',
    'good',
    attack.caught.length,
  );
  if (killed) passenger(s, attack, e);
}

/** Recall a missed move against a live threat once the last collision has settled. */
export function refundSpecial(s: FuryState) {
  if (!s.meter.refund) return;
  if (s.phase === 'intro' || s.phase === 'clear') {
    delete s.meter.refund;
    return;
  }
  const id = nextSpecial(s);
  // Offer Dung Fu on the incoming beat, giving a thumb the whole overrun
  // to answer. The counter itself still waits until the very last instant.
  const reach = specialReach(id, 0);
  if (!s.enemies.some((e) => !e.shove && inRange(s, e, id, reach, REACH))) {
    s.meter.refund = 'banked';
    return;
  }
  if (s.meter.refund === 'offered') return;
  s.meter.refund = 'offered';
  if (specialReady(s)) s.events.push({ type: 'special', stage: 'ready', id });
}

function expireCover(s: FuryState) {
  const meter = s.meter;
  if (meter.protectedUntil !== undefined && s.step >= meter.protectedUntil)
    delete meter.protectedUntil;
  const { guard, reserved } = meter;
  if (reserved && s.step >= reserved.untilTick) {
    delete meter.reserved;
    releaseBank(s, reserved.atHit);
  }
  if (!guard || s.step < guard.untilTick) return;
  if (!afterglowTicks(s)) delete meter.guard;
  if (!guard.footwork && s.step === guard.untilTick)
    releaseBank(s, guard.atHit);
}

function releaseBank(s: FuryState, atHit: number) {
  if (s.tally.lastSpecial?.atHit === atHit) return;
  const fresh = s.tally.hits - atHit;
  if (fresh === 0) s.meter.refund = 'banked';
  else if (fresh < specialCost(s.stop) && specialReady(s))
    s.events.push({ type: 'special', stage: 'ready', id: nextSpecial(s) });
}

/** First tick after the last active pose, before the trailing guard. */
export function specialEndTick(move: SpecialAttack) {
  const ticks = move.footwork
    ? commandShow(move.footwork.code).ticks
    : SPECIAL_TICKS[move.id];
  return move.startTick + ticks;
}

/** The stance still covers a tap resolved on this tick. */
export function specialRunning(move: SpecialAttack | undefined, tick: number) {
  return move !== undefined && tick < specialEndTick(move);
}

// A shorter page can play all the way through during a long wind-up.
function releaseLead(s: FuryState) {
  const power = s.meter;
  const live = power.backing?.pop();
  if (live) power.special = live;
  else delete power.special;
  if (!power.backing?.length) delete power.backing;
}

function retireBacking(s: FuryState) {
  const list = s.meter.backing;
  if (!list) return;
  for (let i = list.length - 1; i >= 0; i--)
    if (!specialRunning(list[i], s.step)) list.splice(i, 1);
  if (!list.length) delete s.meter.backing;
}

/** Close both windows before judging taps so the first ordinary miss counts again. */
export function expireSpecial(s: FuryState) {
  const power = s.meter;
  restCommands(s);
  expireCover(s);
  // A press on this exact tick can still counter a hit about to land.
  if (power.refund && (s.inbox.includes('S') || s.inbox.includes('sDown')))
    refundSpecial(s);
  retireBacking(s);
  const move = power.special;
  if (!move || specialRunning(move, s.step)) return;
  releaseLead(s);
  guardAfter(s, move);
}

function guardAfter(s: FuryState, move: SpecialAttack) {
  const power = s.meter;
  const untilTick = s.step + GUARD_TICKS;
  if (
    power.special &&
    !move.footwork &&
    s.tally.lastSpecial?.atHit !== move.atHit
  )
    power.reserved = { atHit: move.atHit, untilTick };
  if (!power.special)
    power.guard = {
      untilTick,
      atHit: move.atHit,
      ...(move.performed ? { performed: move.performed } : {}),
      ...(move.footwork ? { footwork: move.footwork } : {}),
    };
  if (!move.footwork && specialReady(s))
    s.events.push({ type: 'special', stage: 'ready', id: nextSpecial(s) });
}

/** One hit per ticket across the full sweep, including the way back. */
export function stepSpecial(s: FuryState) {
  // Oldest strikes get first choice. A later strike only sees surviving targets.
  if (s.meter.backing)
    for (const act of s.meter.backing)
      if (act.footwork) performCommand(s, act, act.footwork);
  const attack = s.meter.special;
  if (!attack) return;
  if (attack.footwork) return performCommand(s, attack, attack.footwork);
  sweep(s, attack);
}

function sweep(s: FuryState, attack: SpecialAttack) {
  const t = (s.step - attack.startTick) / SPECIAL_TICKS[attack.id];
  const reach = specialReach(attack.id, t);
  // A returned round can remove its owner too. A repeated ticket is protected by caught.
  for (let i = s.enemies.length - 1; i >= 0; i -= 1) {
    const e = s.enemies[i];
    if (!e || !inRange(s, e, attack.id, reach)) continue;
    if (!attack.caught.includes(e.uid)) clobber(s, attack, e);
  }
}
