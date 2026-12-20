import { beforeDeadline, depthOrder } from '../tuning';
import { wound } from '../combat/blast';
import { type EnemyPlacement, sampleEnemy } from '../combat/paths';
import type { Enemy, Freezer, FuryState, Side } from '../types/types';
import { BACK_ROW, directedLane, outOfReach, visiblePrey } from './crew';

/** Seconds from a wide-open door to first bite. */
export const FISH_FLIGHT = 0.175;

/** Give the door time to clear the ice box before launching a fish. */
export const OPEN_DOOR = 0.22;

function attackable(s: FuryState, target: Enemy, out: EnemyPlacement) {
  if (!visiblePrey(s, target)) return false;
  const d = sampleEnemy(target, s.time + FISH_FLIGHT, out).d;
  return d >= outOfReach(s) && d <= BACK_ROW;
}

function nextMeal(s: FuryState, side: Side) {
  const lane = directedLane(s) || side;
  const out: EnemyPlacement = { x: 0, y: 0, d: 0, side };
  let best: Enemy | undefined;
  let weight = 0;
  for (const e of s.enemies) {
    if (!attackable(s, e, out)) continue;
    const w = e.d + (e.side === lane ? 500 : 0);
    if (depthOrder(w, weight) > 0) {
      best = e;
      weight = w;
    }
  }
  return best;
}

function bite(s: FuryState, box: Freezer) {
  const shot = box.shot;
  if (!shot || beforeDeadline(s.time, shot.at)) return;
  const target = s.enemies.find((e) => e.uid === shot.uid);
  if (target && visiblePrey(s, target)) {
    wound(s, target, 2, 'gadget', 'good');
    box.ammo--;
  }
  delete box.shot;
}

function shoot(s: FuryState, box: Freezer) {
  const e = nextMeal(s, box.side);
  // Wait for the next eligible body. Avoid scanning both lanes on every tick.
  box.next = s.time + 0.05;
  if (!e) return;
  box.shot = { uid: e.uid, at: s.time + FISH_FLIGHT };
  box.next = s.time + 0.44;
  s.events.push({
    type: 'gadget',
    id: 'fridge',
    side: e.side,
    x: e.x,
    delay: FISH_FLIGHT,
    target: e.uid,
  });
}

/** A fridge can miss on the way down. Keep feeding it until it leaves the lane. */
export function runFreezer(s: FuryState) {
  const box = s.freezer;
  if (!box || (beforeDeadline(s.time, box.next) && !box.shot)) return;
  bite(s, box);
  if (box.shot) return;
  if (!beforeDeadline(s.time + FISH_FLIGHT, box.until) || !box.ammo) {
    delete s.freezer;
    return;
  }
  if (!beforeDeadline(s.time, box.next)) shoot(s, box);
}
