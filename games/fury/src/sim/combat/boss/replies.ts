import { retreat, withinReach } from '../paths';
import { beforeDeadline, STRIKE } from '../../tuning';
import type { BossBout } from '../../types/fight';
import type { Cause, Enemy, FuryState } from '../../types/types';

type Boxer = Extract<BossBout, { kind: 'box' }>;

function nextHand(s: FuryState, e: Enemy, bout: Boxer) {
  const stance = (e.count - 1 + (s.stop >= 36 ? 2 : 0)) % 4;
  if (stance === 2) return 'low';
  if (stance === 3) return 'upper';
  return bout.counters ? 'cross' : 'jab';
}

function nextFoot(bout: Extract<BossBout, { kind: 'suit' }>, right: boolean) {
  if (bout.right && (right || !bout.left)) return 'right';
  return bout.left ? 'left' : 'bare';
}

function nextSeat(bout: Extract<BossBout, { kind: 'tower' }>) {
  if (!bout.tier) return 'chair';
  return bout.lean ? 'brace' : 'carry';
}

/** Select the live part only after the previous action has fully recovered. */
export function setAttack(s: FuryState, e: Enemy) {
  const bout = e.bout;
  if (!bout) return;
  bout.changed = s.time;
  switch (bout.kind) {
    case 'box':
      bout.move = nextHand(s, e, bout);
      break;
    case 'wheel':
      bout.taps = 0;
      bout.move = 'roll';
      break;
    case 'hatch':
      bout.move = 'door';
      break;
    case 'tower':
      bout.move = nextSeat(bout);
      break;
    case 'suit':
      bout.move = nextFoot(bout, s.stop >= 36 === (e.count % 2 === 1));
      break;
    case 'cart':
      bout.taps = 0;
      bout.move = s.stop < 36 ? 'roll' : 'steal';
      break;
    case 'pan':
      bout.move = 'swing';
      break;
    case 'second':
      if (bout.move !== 'solo') bout.move = 'catch';
  }
}

// Recoil first, then present the exposed chin. This is a free opening even
// for a late draw or a missed tap. It never arms a second damage contact.
function exposed(s: FuryState, e: Enemy, perch: number, close = false) {
  const bout = e.bout;
  if (!bout) return;
  bout.changed = s.time;
  e.shove = { from: e.d, at: s.time };
  e.path = { type: 'lunge', d: close ? STRIKE : perch, span: 0.32 };
  e.at = s.time + (close ? 0.18 : 0.52);
  e.v = 0;
  bout.free = e.at + 0.42;
  e.next = Math.max(e.next, bout.free);
}

/** Withdraw an unused bonus, including one in a two-boss press. */
export function closeOpening(s: FuryState, e: Enemy, perch: number) {
  const bout = e.bout;
  if (!bout?.free || beforeDeadline(s.time, bout.free)) return;
  delete bout.free;
  retreat(e, s.time, perch);
}

/** Only real boss contact can end a run of unbroken counters. */
export function missedBout(e: Enemy, time: number) {
  const bout = e.bout;
  if (!bout) return;
  delete bout.free;
  if (bout.kind === 'box') bout.counters = 0;
  if (bout.kind === 'hatch') bout.move = 'closed';
  if (bout.kind === 'wheel' || bout.kind === 'cart') bout.move = 'reset';
  bout.changed = time;
}

function flip(bout: Extract<BossBout, { kind: 'pan' }>, time: number) {
  // Both handles belong to one skillet. A double tap adds lift in midair.
  if (bout.flipped === undefined || time - bout.flipped >= 0.68)
    bout.flipped = time;
  bout.move = 'flip';
  bout.flips++;
}

function spill(s: FuryState, e: Enemy, perch: number) {
  const partner = s.enemies.find((n) => n.kind === 'boss' && n !== e);
  const other = partner?.bout;
  if (other?.kind === 'pan') flip(other, s.time);
  if (!partner || !other || partner.path.type !== 'lunge' || other.free) return;
  if (other.kind === 'cart') other.move = 'spill';
  if (other.kind === 'second') other.move = 'slip';
  exposed(s, partner, perch, withinReach(partner, s.time, s.mods.reach, false));
}

function reverse(s: FuryState, e: Enemy, perch: number, bout: BossBout) {
  if (bout.kind === 'cart') bout.move = 'spill';
  if (bout.kind === 'wheel') bout.move = 'reverse';
  spill(s, e, perch);
  e.path = { type: 'hold', d: perch };
  e.shove = { from: e.d, at: s.time, span: 0.36 };
  e.next = s.time + 0.86;
}

// Keep the wheel at the heel. The second push actually stalls the tread,
// and both holds expire into the same single forward pass.
function push(s: FuryState, e: Enemy, perch: number) {
  const bout = e.bout;
  if (bout?.kind !== 'wheel' && bout?.kind !== 'cart') return false;
  bout.taps++;
  bout.changed = s.time;
  if (bout.taps >= (bout.kind === 'cart' ? 2 : 3)) {
    reverse(s, e, perch, bout);
    return true;
  }
  const stall = bout.taps === 2;
  if (bout.kind === 'wheel') bout.move = stall ? 'stall' : 'slow';
  const span = stall ? 0.44 : 0.28;
  const from = stall ? STRIKE : Math.max(STRIKE, e.d);
  e.shove = { at: s.time, from: e.d, span: 0.12 };
  e.path = { type: 'lunge', d: from, span };
  e.at = s.time + span;
  e.v = 250;
  return true;
}

function buckle(s: FuryState, e: Enemy, side: Enemy['side'], perch: number) {
  const bout = e.bout;
  if (bout?.kind !== 'tower' || !bout.tier || bout.free) return false;
  bout.hit = s.time;
  bout.changed = s.time;
  if (!bout.lean || (bout.lean === side && bout.move !== 'brace')) {
    bout.lean = side;
    bout.move = 'brace';
    return false;
  }
  bout.tier--;
  bout.lean = 0;
  bout.move = 'drop';
  exposed(s, e, perch);
  return true;
}

function struckByCommand(s: FuryState, e: Enemy) {
  const current = s.meter.special;
  if (current?.footwork && current.caught.includes(e.uid)) return true;
  return !!s.meter.backing?.some(
    (move) => move.footwork && move.caught.includes(e.uid),
  );
}

function shed(bout: Extract<BossBout, { kind: 'suit' }>, both: boolean) {
  if (both || bout.move === 'left') bout.left = false;
  if (both || bout.move === 'right') bout.right = false;
  if (!bout.left && !bout.right) bout.move = 'bare';
}

function breakPart(
  s: FuryState,
  e: Enemy,
  bout: BossBout,
  perch: number,
  cause: Cause,
) {
  switch (bout.kind) {
    case 'box':
      bout.counters++;
      if (bout.counters < 2) return false;
      bout.counters = 0;
      bout.move = 'chin';
      exposed(s, e, perch);
      return true;
    case 'tower':
      return buckle(s, e, e.side, perch);
    case 'suit':
      shed(bout, cause === 'special' && struckByCommand(s, e));
      return false;
    case 'hatch':
      bout.move = 'jammed';
      bout.changed = s.time;
      return false;
    case 'wheel':
      return push(s, e, perch);
    case 'cart':
      if (bout.move === 'roll') return push(s, e, perch);
      bout.move = 'spill';
      break;
    case 'pan':
      flip(bout, s.time);
      break;
    case 'second':
      if (bout.move === 'solo') return false;
      bout.move = 'slip';
  }
  bout.changed = s.time;
  spill(s, e, perch);
  return false;
}

function fixedOpening(bout: BossBout) {
  return (
    bout.kind === 'box' ||
    bout.kind === 'tower' ||
    bout.kind === 'cart' ||
    bout.kind === 'second'
  );
}

/** Respond once, after damage. A support can buckle its owner, never award its kill. */
export function answerBout(
  s: FuryState,
  e: Enemy,
  cause: Cause,
  perch: number,
) {
  if (cause !== 'kick' && cause !== 'rampage' && cause !== 'special')
    return false;
  if (e.job === 'support') {
    const owner = s.enemies.find((n) => n.uid === e.owner);
    if (owner) buckle(s, owner, e.side, perch);
  }
  const bout = e.bout;
  if (!bout || e.hp <= 0 || e.path.type !== 'lunge') return false;
  bout.hit = s.time;
  const bonus = !!bout.free;
  delete bout.free;
  // Taking the bonus never grants another stagger. A live mechanism still
  // responds when a partner's stumble put it into reach.
  if (bonus && fixedOpening(bout)) return false;
  return breakPart(s, e, bout, perch, cause);
}

function shaken(e: Enemy, b: BossBout) {
  if (b.kind === 'cart') return e.actor === 'organCart' && b.move === 'spill';
  if (b.kind === 'wheel') return e.actor === 'turkey' && b.move === 'reverse';
  if (b.kind !== 'box' || b.hit < e.born) return false;
  return e.actor === 'toasterBoss' || e.actor === 'brenda';
}

/** A fist knocked out of line or an overturned cart spills its cargo just once. */
export function counterPitch(s: FuryState, e: Enemy) {
  const b = e.bout;
  if (!b || b.dislodged || !shaken(e, b)) return false;
  b.dislodged = true;
  e.ammo = 1;
  e.next = s.time + s.grid.beat;
  return true;
}

/** An uppercut and a bracing hand commit earlier. Neither shortens a thumb's reply. */
export function reachSpan(e: Enemy, base: number) {
  const move = e.bout?.move;
  if (move === 'low' || move === 'left') return base + 0.1;
  if (move === 'upper' || move === 'brace') return base + 0.16;
  if (move === 'cross' || move === 'swing') return base + 0.07;
  return base;
}

/** The single act can trade rails after losing its partner or closing a jammed hatch. */
export function tradesRails(e: Enemy, time: number) {
  const b = e.bout;
  if (!b || !e.count) return false;
  if (b.kind === 'second' && b.move !== 'solo') b.move = 'solo';
  else if (b.kind === 'hatch' && b.move === 'jammed' && e.count === 2)
    b.move = 'closed';
  else return false;
  b.changed = time;
  return true;
}
