import { planted } from '../combat/carry';
import { bystander, rampage } from '../combat/slay';
import { beforeDeadline, REACH } from '../tuning';
import type { Enemy, FuryState, Side } from '../types/types';
import { canTakePerk, type GadgetId, type PerkId } from '../types/perk-ids';

// The advance party gets another hand every six stops. Buying their gear
// early keeps paying off: on arrival the hire is an upgrade instead.
const CREW: readonly [stop: number, perk: GadgetId][] = [
  [9, 'fridge'],
  [15, 'sheepish'],
  [21, 'frog'],
  [27, 'coil'],
  [33, 'cod'],
];

/** Which machine reports for duty on the way into this stop, if any. */
export function recruitAt(stop: number) {
  return CREW.find(([at]) => at === stop)?.[1];
}

/** Apply the free rank once, when crossing the stop boundary. */
export function hireCrew(perks: PerkId[], stop: number) {
  const hire = recruitAt(stop);
  if (!hire || !canTakePerk(perks, hire)) return;
  perks.push(hire);
  return hire;
}

/** A saved checkpoint from an older tour has no crew yet. Keep its perk order intact. */
export function withCrew(perks: readonly PerkId[], stop: number) {
  const held = [...perks];
  for (const [at, id] of CREW)
    if (at <= stop && !held.includes(id)) held.push(id);
  return held;
}

/** The bend in every phone lane keeps this whole band on stage. */
export const BACK_ROW = 420;

/** A machine can never get between a hoof and a target already in reach. */
export function outOfReach(s: FuryState) {
  return Math.max(205, REACH * s.mods.reach * (rampage(s) ? 1.5 : 1) + 1);
}

/** Only a committed lunge exposes a boss. Keep the entrance and ammunition intact. */
export function machinePrey(e: Enemy) {
  if (bystander(e) || e.kind === 'shot') return false;
  if (e.hard || e.crossed || e.hp <= 0) return false;
  if (e.kind === 'boss') return e.path.type === 'lunge';
  return e.path.type !== 'arc' && e.path.type !== 'hold';
}

/** The target still has to be in the back row when the order arrives. */
export function visiblePrey(s: FuryState, e: Enemy) {
  return e.d <= BACK_ROW && e.d >= outOfReach(s) && machinePrey(e);
}

/** Prefer the commanded side for one beat, then let the crew pick its own. */
export function directedLane(s: FuryState): Side | 0 {
  return s.orders && beforeDeadline(s.time, s.orders.until) ? s.orders.side : 0;
}

/** A clean kick can aim a pending assist. It never shortens a reload. */
export function sendOrder(s: FuryState, first: Enemy) {
  if (!s.gadgets.length || !planted(s, first)) return;
  s.orders = { side: first.side, until: s.time + s.grid.beat };
}
