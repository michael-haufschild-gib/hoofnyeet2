import { CIRCUIT } from '../content/worlds';
import { STEP } from '../tuning';
import type { Cause, Enemy, FuryEvent, FuryState } from '../types/types';

const FIRST = 3 * CIRCUIT + 3;

/** Offsets from boss entrance for both the incoming rack and its collapse. */
export const RAMPART = {
  armTick: 120,
  fireTick: 600,
  restTicks: 66,
  panel: 4,
};

/** Each returning wall adds a rivet every third appearance. */
export function wallStrength(stop: number) {
  return 12 + Math.min(4, Math.floor((stop - FIRST) / 15));
}

/** Give the pair a wall between featured duels, unless a prize needs that space. */
export function raiseRampart(s: FuryState) {
  if (s.stop < FIRST || (s.stop - FIRST) % 5 !== 0) return;
  if (s.enemies.some((e) => e.kind === 'pinata')) return;
  if (s.chart.some((e) => e.kind === 'pinata')) return;
  s.rampart = { stage: 'push', strength: wallStrength(s.stop) };
}

function age(s: FuryState) {
  return Math.round((s.time - s.since) / STEP);
}

function stray(s: FuryState, cause: Cause) {
  if (cause === 'super') return s.meter.sweep.side !== 0;
  return cause === 'gadget' || cause === 'blast' || cause === 'gas';
}

/** Lunges come out from cover. A loaded barrel keeps any damage already booked on entry. */
export function hitsPanel(s: FuryState, e: Enemy, cause: Cause) {
  if (s.rampart?.stage !== 'push' || e.kind !== 'boss') return false;
  if (e.path.type !== 'hold' || e.intercepted || !e.count) return false;
  if (age(s) <= RAMPART.armTick || !stray(s, cause)) return false;
  s.events.push({ type: 'clang', uid: e.uid });
  return true;
}

// An earned command knocks a panel loose even when it was the guard that saved the pony.
function impact(e: FuryEvent) {
  switch (e.type) {
    case 'footwork':
      return 6;
    case 'kick':
      return Number(e.d > 0);
    case 'clang':
      return Number(e.side !== undefined);
    case 'super':
      return 1;
    case 'launch':
      return Number(e.kind === 'drive');
    case 'bonk':
      return Number(e.guarded !== undefined);
    case 'hit':
      if (e.footwork) return 3;
      return Number(e.source === 'special' || e.returned !== undefined);
    default:
      return 0;
  }
}

/** A winning swing buys its respite before anyone else reaches the heels on that tick. */
export function strikeRampart(s: FuryState, from: number) {
  const wall = s.rampart;
  if (wall?.stage !== 'push' || age(s) <= RAMPART.armTick) return;
  for (let i = from; i < s.events.length; i++) {
    const e = s.events[i];
    if (e) wall.strength -= impact(e);
  }
  if (wall.strength > 0 || !s.enemies.some((e) => e.kind === 'boss')) return;
  s.rampart = { stage: 'open', tick: s.step };
  s.events.push({ type: 'rampart', stage: 'break' });
}

function spent(s: FuryState) {
  const wall = s.rampart;
  if (wall?.stage !== 'load') return;
  delete wall.owner;
  if (--wall.shells === 0) delete s.rampart;
}

/** Loose panels wait for an empty barrel. The normal pitch reserves the lane. */
export function loadPanel(s: FuryState, e: Enemy) {
  const wall = s.rampart;
  if (wall?.stage !== 'load' || wall.owner !== undefined) return false;
  wall.owner = e.uid;
  e.ammo = 1;
  e.next = s.time + s.grid.beat;
  return true;
}

/** A flying panel keeps its armour through the same flight as its owner's usual shot. */
export function firePanel(s: FuryState, e: Enemy) {
  const wall = s.rampart;
  if (wall?.stage !== 'load' || wall.owner !== e.uid) return false;
  spent(s);
  return true;
}

function checkBarrel(s: FuryState, owner?: number) {
  if (owner === undefined) return;
  for (const e of s.enemies) if (e.uid === owner) return;
  spent(s);
}

/** Defensive saves on the last tick still count before a surviving panel can load. */
export function settleRampart(s: FuryState, contacts: number) {
  if (s.phase !== 'boss' || !s.enemies.some((e) => e.kind === 'boss')) {
    delete s.rampart;
    return;
  }
  strikeRampart(s, contacts);
  const wall = s.rampart;
  if (wall?.stage === 'load') return checkBarrel(s, wall.owner);
  if (wall?.stage === 'open') {
    if (s.step - wall.tick >= RAMPART.restTicks) delete s.rampart;
    return;
  }
  if (!wall || age(s) < RAMPART.fireTick) return;
  const shells = Math.ceil(wall.strength / RAMPART.panel);
  s.rampart = { stage: 'load', shells };
  s.events.push({ type: 'rampart', stage: 'spill' });
}
