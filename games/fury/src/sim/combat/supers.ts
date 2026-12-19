import { makingEntrance, wound } from './blast';
import { plusOneAt, sunStop } from '../content/realms';
import { bystander, perkFired, slay } from './slay';
import { LESSON_STOPS } from '../tuning';
import { BACK_ROW } from '../gear/crew';
import type { Enemy, FuryState, Side, SuperId } from '../types/types';

/** Seconds a fired super keeps clearing its lane. */
export const SWEEP_TIME = 1.3;

/** The chute stays above the strike zone until each rubber bale has cleared Buttercup. */
export const HAY_FLIGHT = 0.31;

/** The rollers hit the ground next to the pony before driving down the lane. */
export const CHIPPER = { drop: 0.2, start: 140, speed: 660 };

/** Weapon age at the first bite. */
export function chipperBite(x: number) {
  return (
    CHIPPER.drop + Math.max(0, Math.abs(x) - CHIPPER.start) / CHIPPER.speed
  );
}

/** The armoury, in the order worlds unlock it. */
export const SUPERS: readonly { id: SuperId; name: string; cry: string }[] = [
  { id: 'chipper', name: 'WOODCHIPPER', cry: 'FEED THE MACHINE' },
  { id: 'vortex', name: 'BLACK HOLE', cry: 'SPAGHETTI TIME' },
  { id: 'sun', name: 'THE SUN', cry: 'FACTOR ZERO' },
  { id: 'nuke', name: 'NUCLEAR OPTION', cry: 'BOTH SIDES. ALL OF IT.' },
  { id: 'boot', name: 'THE BOOT', cry: 'SIZE NINE HUNDRED' },
  { id: 'jaws', name: 'DENTAL PLAN', cry: 'OPEN WIDE' },
  { id: 'piano', name: 'PIANO RAIN', cry: 'ALL THE WRONG NOTES' },
  { id: 'ufo', name: 'ABDUCTION', cry: 'PROBING HOUR' },
  { id: 'laser', name: 'EVIL EYE', cry: 'IT SAW EVERYTHING' },
];

/** Display name of a super. */
export function superName(weapon: SuperId) {
  return SUPERS.find((entry) => entry.id === weapon)?.name ?? 'SUPER';
}

/**
 * Each new weapon gets its debut. Once all nine are unlocked, advancing
 * four slots each level covers all nine before repeating an opener and
 * keeps adjacent levels' first volleys distinct.
 */
export function pickSuper(stop: number, used: number): SuperId {
  const unlocked = Math.min(SUPERS.length, 1 + stop);
  const first = stop < SUPERS.length ? unlocked - 1 : (stop * 4) % unlocked;
  const index = (((first - used) % unlocked) + unlocked) % unlocked;
  return SUPERS[index]?.id ?? 'chipper';
}

/** Fraction of the entrance arc where each boss starts lifting its ammunition. */
export const BARREL_LIFT = 0.7;

/** A pair can be detonated together as soon as the second round comes into view. */
export function nuclearOpening(s: FuryState) {
  let barrels = 0;
  let lifting = true;
  for (const e of s.enemies) {
    if (!makingEntrance(e)) continue;
    barrels++;
    const arc = e.path;
    if (arc.type === 'arc' && s.time < arc.at + BARREL_LIFT * arc.span)
      lifting = false;
  }
  if (barrels !== 2) return null;
  return lifting ? 'both' : 'aim';
}

// Late sweeps grow faster than boss armour. Leave room for a return
// against a fresh headliner, but let a well-timed nuke keep its full bite.
function sweepDamage(s: FuryState, e: Enemy) {
  const power = 3 + Math.floor(s.stop / 2);
  if (s.meter.sweep.side === 0) return power;
  if (sunStop(s.route, s.stop))
    return Math.min(power, Math.ceil(e.maxHp * 0.67));
  if (plusOneAt(s.route, s.stop))
    return Math.min(power, Math.ceil(e.maxHp * 0.36));
  return power;
}

/** Until both barrels rise, the other boss takes ordinary blast splash. */
function strikeBoss(s: FuryState, e: Enemy, aim: Side) {
  const splash = e.side !== aim && nuclearOpening(s) === 'aim';
  wound(s, e, splash ? 2 : sweepDamage(s, e), 'super', 'perfect');
}

function castHay(s: FuryState, e: Enemy) {
  if (e.kind === 'shot') return;
  const start = s.meter.sweep.until - SWEEP_TIME;
  const fed = Math.max(s.time + 0.06, start + chipperBite(e.d));
  const side = e.side === 1 ? -1 : 1;
  s.missiles.push({
    uid: e.uid,
    side,
    kind: 'bale',
    rollAt: fed + HAY_FLIGHT,
    actor: e.actor,
    d: 0,
    end: BACK_ROW,
    pierce: 1,
    chain: 1,
    big: false,
    bounced: true,
  });
  s.events.push({ type: 'launch', kind: 'bale', side, uid: e.uid });
}

function inLane(e: Enemy, side: Side | 0) {
  return !bystander(e) && !e.crossed && (side === 0 || e.side === side);
}

/** A carried AUTO can wait for an actual face to enter its lane. */
export function autoInSight(s: FuryState, aim: Side) {
  if (s.stop < LESSON_STOPS || s.phase !== 'wave') return true;
  const side = s.meter.weapon === 'nuke' ? 0 : aim;
  return s.enemies.some((e) => inLane(e, side) && e.d <= BACK_ROW);
}

function caught(s: FuryState, e: Enemy, edge: number) {
  if (!inLane(e, s.meter.sweep.side)) return false;
  return s.stop < LESSON_STOPS || e.kind === 'boss' || e.d <= edge;
}

/** A sweep keeps chewing through arrivals. Bosses only take the opening hit. */
function mow(s: FuryState, aim: Side | 0) {
  const sweep = s.meter.sweep;
  // Those on stage take the full blast. Let later arrivals walk into the effect.
  const edge = aim ? BACK_ROW : BACK_ROW - 80;
  const live = s.enemies.filter((e) => caught(s, e, edge));
  for (const e of live) {
    if (e.kind === 'boss') {
      if (aim) strikeBoss(s, e, aim);
      continue;
    }
    sweep.chain += 1;
    slay(s, e, 'super', 'perfect', Math.min(sweep.chain, 9));
    if (sweep.rubberHay) castHay(s, e);
  }
  sweepMissiles(s, sweep.side);
}

function sweepMissiles(s: FuryState, side: Side | 0) {
  if (s.missiles.length === 0) return;
  s.missiles = s.missiles.filter(
    (m) => m.actor === 'gutterBall' || (side !== 0 && m.side !== side),
  );
}

/**
 * Fires the armed super down one side. With a photocopier the same weapon
 * arms once more as soon as this firing is over.
 */
export function unleash(s: FuryState, side: Side) {
  const power = s.meter;
  const weapon = power.weapon;
  const again = s.mods.encore && !power.copy;
  power.armed = false;
  power.meter = 0;
  power.copy = false;
  power.copyAt = again ? s.time + SWEEP_TIME + 0.15 : 0;
  power.sweep = {
    side: weapon === 'nuke' ? 0 : side,
    until: s.time + SWEEP_TIME,
    chain: 0,
  };
  if (weapon === 'chipper' && s.mods.rubber) power.sweep.rubberHay = true;
  const pony = s.pony;
  pony.invuln = Math.max(pony.invuln, s.time + SWEEP_TIME);
  pony.lastKick = { at: s.time, side, grade: 'perfect', y: 0 };
  s.events.push({ type: 'super', weapon, side });
  mow(s, side);
  if (again) return;
  power.used += 1;
  power.weapon = pickSuper(s.stop, power.used);
}

/** Keeps a fired super chewing through whoever walks into its lane. */
export function stepSuper(s: FuryState) {
  const power = s.meter;
  if (s.time < power.sweep.until) mow(s, 0);
  if (power.copyAt <= 0 || s.time < power.copyAt) return;
  power.copyAt = 0;
  power.copy = true;
  power.armed = true;
  power.meter = 1;
  perkFired(s, 'carbon');
  s.events.push({ type: 'armed', weapon: power.weapon });
}
