import { wound } from './blast';
import { perkFired, slay } from './slay';
import type { Enemy, FuryState, Side, SuperId } from './types';

/** Seconds a fired super keeps clearing its lane. */
export const SWEEP_TIME = 1.3;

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
 * The weapon the next full meter arms. Each world unlocks one more; a world
 * opens with its newest and then works back through the older ones.
 */
export function pickSuper(stop: number, used: number): SuperId {
  const unlocked = Math.min(SUPERS.length, 1 + stop);
  const index = (((unlocked - 1 - used) % unlocked) + unlocked) % unlocked;
  return SUPERS[index]?.id ?? 'chipper';
}

/** Damage a super does to a boss caught on its side. */
function bossDamage(s: FuryState) {
  return 3 + Math.floor(s.stop / 2);
}

function caught(s: FuryState, e: Enemy) {
  const side = s.fury.sweep.side;
  return e.kind !== 'vip' && !e.crossed && (side === 0 || e.side === side);
}

/** Turns everyone on the swept side into gore; a boss is only maimed. */
function mow(s: FuryState, bosses: boolean) {
  const sweep = s.fury.sweep;
  const live = s.enemies.filter((e) => caught(s, e));
  for (const e of live) {
    if (e.kind === 'boss') {
      if (bosses) wound(s, e, bossDamage(s), 'super', 'perfect');
      continue;
    }
    sweep.chain += 1;
    slay(s, e, 'super', 'perfect', Math.min(sweep.chain, 9));
  }
  s.missiles = s.missiles.filter(
    (m) => sweep.side !== 0 && m.side !== sweep.side,
  );
}

/**
 * Fires the armed super down one side. With a photocopier the same weapon
 * arms once more as soon as this firing is over.
 */
export function unleash(s: FuryState, side: Side) {
  const fury = s.fury;
  const weapon = fury.weapon;
  const again = s.mods.encore && !fury.copy;
  fury.armed = false;
  fury.meter = 0;
  fury.copy = false;
  fury.copyAt = again ? s.time + SWEEP_TIME + 0.15 : 0;
  fury.sweep = {
    side: weapon === 'nuke' ? 0 : side,
    until: s.time + SWEEP_TIME,
    chain: 0,
  };
  const pony = s.pony;
  pony.aim = side;
  pony.invuln = Math.max(pony.invuln, s.time + SWEEP_TIME);
  pony.lastKick = { at: s.time, side, grade: 'perfect', y: 0 };
  s.events.push({ type: 'super', weapon, side });
  mow(s, true);
  if (again) return;
  fury.used += 1;
  fury.weapon = pickSuper(s.stop, fury.used);
}

/** Keeps a fired super chewing through whoever walks into its lane. */
export function stepSuper(s: FuryState) {
  const fury = s.fury;
  if (s.time < fury.sweep.until) mow(s, false);
  if (fury.copyAt <= 0 || s.time < fury.copyAt) return;
  fury.copyAt = 0;
  fury.copy = true;
  fury.armed = true;
  fury.meter = 1;
  perkFired(s, 'carbon');
  s.events.push({ type: 'armed', weapon: fury.weapon });
}
