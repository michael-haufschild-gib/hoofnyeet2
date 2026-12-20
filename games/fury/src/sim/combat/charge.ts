import {
  SPECIAL_DEBUT,
  SPECIAL_POOL,
  regularSpecials,
  ORBITAL_STOP,
  specialCost,
  type SpecialId,
  type SpecialAttack,
  type SpecialBank,
} from '../types/special';
import type { FuryState, Note } from '../types/types';
import { draws } from '../draws';
import { bystander } from './slay';
import { earnCover } from './cover';
import { survivingBosses } from './blast';
import { isSprung } from '../content/venues';
import { CIRCUIT } from '../content/worlds';
import { commandShow } from '../types/command';
import { unspentKicks } from '../types/career';
import { RECENT_COMMANDS, type FootCode } from '../types/footwork';

function freshKicks(s: FuryState) {
  const { special, guard, reserved } = s.meter;
  const tally = s.tally;
  if (special && !special.footwork) return tally.hits - special.atHit;
  if (reserved) return tally.hits - reserved.atHit;
  if (guard && !guard.footwork && s.step < guard.untilTick)
    return tally.hits - guard.atHit;
  return unspentKicks(tally) + (tally.carriedKicks ?? 0);
}

/** The last second of cover can still spend the original charge. New kicks count separately. */
export function specialCharge(s: FuryState) {
  return Math.min(specialCost(s.stop), freshKicks(s));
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

// A POWER performance has no claim on an independently earned SPECIAL.
function bankFree(s: FuryState) {
  const move = s.meter.special;
  return !move || !!move.footwork;
}

/** A full bank waits through the bus ride and the boss announcement. */
export function specialReady(s: FuryState) {
  return (
    bankFree(s) &&
    s.meter.refund !== 'banked' &&
    specialCharge(s) === specialCost(s.stop) &&
    oppositionLeft(s)
  );
}

/** A fresh connection can also call the bank back from the crowd after a complete miss. */
export function creditSpecial(s: FuryState) {
  const returned = s.meter.refund === 'banked';
  if (s.meter.refund) delete s.meter.refund;
  if (bankFree(s) && (returned || freshKicks(s) === specialCost(s.stop)))
    s.events.push({ type: 'special', stage: 'ready', id: nextSpecial(s) });
}

// The six best distinct paid acts count. A displaced act cannot return because the floor only rises.
function performanceValue(bill: FootCode[], code: FootCode) {
  if (bill.includes(code)) return 0;
  const tier = commandShow(code).tier;
  if (bill.length < 6) {
    bill.push(code);
    return tier + 1;
  }
  let lowest = code;
  for (const previous of bill)
    if (commandShow(previous).tier < commandShow(lowest).tier)
      lowest = previous;
  if (lowest === code) return 0;
  bill[bill.indexOf(lowest)] = code;
  return tier - commandShow(lowest).tier;
}

/** A single receipt covers the entire move, including a hit saved by its trailing guard. */
export function redeemSpecial(
  s: FuryState,
  source: number | SpecialAttack | NonNullable<SpecialBank['guard']>,
) {
  if (typeof source === 'number') return spendBank(s, source);
  if (source.footwork) {
    if (source.performed) return false;
    earnCover(s, source, source.footwork.code);
    source.performed = true;
    // Entry checkpoints share the old array. Only a successful act changes the bill.
    const recent = s.tally.recent?.slice(1 - RECENT_COMMANDS) ?? [];
    recent.push(source.footwork.code);
    s.tally.recent = recent;
    const bill = (s.meter.scored ??= []);
    const stake = 500 * Math.min(s.stop + 1, 4 * CIRCUIT);
    const points = stake * performanceValue(bill, source.footwork.code);
    s.tally.score += points;
    s.events.push({ type: 'footwork', ...source.footwork, points });
    return true;
  }
  return spendBank(s, source.atHit);
}

function spendBank(s: FuryState, atHit: number) {
  const last = s.tally.lastSpecial;
  if (last && last.atHit >= atHit) return false;
  s.tally.drawnSpecial = nextSpecial(s, 1);
  if (s.stop < ORBITAL_STOP && s.tally.orbitalAt !== undefined) {
    s.tally.pastOrbitals = (s.tally.pastOrbitals ?? 0) + 1;
    delete s.tally.orbitalAt;
  }
  delete s.tally.carriedKicks;
  delete s.tally.forfeitedAt;
  s.tally.lastSpecial = { atHit, uses: (last?.uses ?? 0) + 1 };
  return true;
}
