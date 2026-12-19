import {
  SPECIAL_COOLDOWN_TICKS,
  SPECIAL_DEBUT,
  SPECIAL_POOL,
  regularSpecials,
  ORBITAL_STOP,
  SPECIAL_COST,
  type SpecialId,
} from '../types/special';
import { STEP } from '../tuning';
import type { FuryState, Grade, Note } from '../types/types';
import { draws } from '../draws';
import { bystander } from './slay';
import { survivingBosses } from './blast';
import { isSprung } from '../content/venues';

function freshKicks(s: FuryState) {
  const reserved = s.meter.special ?? s.meter.guard;
  const tally = s.tally;
  if (reserved) return tally.hits - reserved.atHit;
  return (
    tally.hits - (tally.lastSpecial?.atHit ?? 0) + (tally.carriedKicks ?? 0)
  );
}

/** The last second of cover can still spend the original charge. New kicks count separately. */
export function specialCharge(s: FuryState) {
  return Math.min(SPECIAL_COST, freshKicks(s));
}

function hostile(e: Note) {
  return !bystander(e) && !isSprung(e.actor);
}

/** The last boss takes the remaining escort off stage with it, including scheduled arrivals. */
export function oppositionLeft(s: FuryState) {
  if (s.phase === 'boss') return survivingBosses(s) > 0;
  if (s.phase !== 'wave') return false;
  return (
    s.enemies.some((e) => !e.crossed && e.hp > 0 && hostile(e)) ||
    s.chart.some(hostile)
  );
}

function randomSpecial(
  regular: number,
  laser: boolean,
  roll: number,
  previous?: SpecialId,
): SpecialId {
  const count = regular + Number(laser);
  const last =
    previous === 'orbital'
      ? regular
      : SPECIAL_POOL.indexOf(previous ?? 'orbital');
  const omit = previous !== undefined && last < count;
  const index = Math.floor(roll * (count - Number(omit)));
  const pick = omit && index >= last ? index + 1 : index;
  return pick === regular ? 'orbital' : (SPECIAL_POOL[pick] ?? 'quake');
}

function deal(s: FuryState, paid: number, previous?: SpecialId): SpecialId {
  const debut = s.tally.orbitalAt;
  if (paid === debut) return 'orbital';
  const seen = debut !== undefined && paid > debut;
  const ordinary = paid - (s.tally.pastOrbitals ?? 0) - (seen ? 1 : 0);
  const regular = regularSpecials(ordinary);
  if (regular > 3 && SPECIAL_DEBUT[regular - 1] === ordinary)
    return SPECIAL_POOL[regular - 1] ?? 'quake';
  const laser = seen && s.stop >= ORBITAL_STOP;
  const roll = draws(s.seed, 'fury:special', paid >>> 0)();
  return randomSpecial(regular, laser, roll, previous);
}

/** Only paid hits advance the draw. A preview walks the same decisions without touching the bank. */
export function nextSpecial(s: FuryState, ahead = 0): SpecialId {
  const paid = s.tally.lastSpecial?.uses ?? 0;
  let id = s.tally.drawnSpecial ?? deal(s, paid);
  for (let i = 1; i <= ahead; i++) id = deal(s, paid + i, id);
  return id;
}

/** A full bank waits through the bus ride and the boss announcement. */
export function specialReady(s: FuryState) {
  return (
    !s.meter.special &&
    !s.tally.cooldownTicks &&
    s.meter.refund !== 'banked' &&
    specialCharge(s) === SPECIAL_COST &&
    oppositionLeft(s)
  );
}

const PERFECT_REBATE = Math.round(0.1 / STEP);

/** A paid attack rests only in live combat. Clear the lock before judging this tick's presses. */
export function coolSpecial(s: FuryState, ticks = 1) {
  const owed = s.tally.cooldownTicks;
  if (!owed || (s.phase !== 'wave' && s.phase !== 'boss')) return;
  if (owed > ticks) {
    s.tally.cooldownTicks = owed - ticks;
    return;
  }
  delete s.tally.cooldownTicks;
  if (specialReady(s))
    s.events.push({ type: 'special', stage: 'ready', id: nextSpecial(s) });
}

/** A fresh connection can also call the bank back from the crowd after a complete miss. */
export function creditSpecial(s: FuryState, grade: Grade) {
  if (s.tally.cooldownTicks) {
    if (grade === 'perfect') coolSpecial(s, PERFECT_REBATE);
    return;
  }
  const returned = s.meter.refund === 'banked';
  if (s.meter.refund) delete s.meter.refund;
  if (!s.meter.special && (returned || freshKicks(s) === SPECIAL_COST))
    s.events.push({ type: 'special', stage: 'ready', id: nextSpecial(s) });
}

/** A single receipt covers the entire move, including a hit saved by its trailing guard. */
export function redeemSpecial(s: FuryState, atHit: number) {
  const last = s.tally.lastSpecial;
  if (last && last.atHit >= atHit) return false;
  s.tally.drawnSpecial = nextSpecial(s, 1);
  if (s.stop < ORBITAL_STOP && s.tally.orbitalAt !== undefined) {
    s.tally.pastOrbitals = (s.tally.pastOrbitals ?? 0) + 1;
    delete s.tally.orbitalAt;
  }
  delete s.tally.carriedKicks;
  s.tally.cooldownTicks = SPECIAL_COOLDOWN_TICKS;
  s.tally.lastSpecial = { atHit, uses: (last?.uses ?? 0) + 1 };
  return true;
}
