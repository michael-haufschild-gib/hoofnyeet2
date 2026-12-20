import { pressedLeg } from './buttons';
import type { FuryState, Side } from '../types/types';
import { purge } from './blast';
import { bystander } from './slay';

/** Steps from the initiating kick to the impact after two somersaults. */
export const DETONATION_TICKS = 110;

const TAPS = 6;
const WINDOW_TICKS = 108;
const REPEAT_TICKS = 9;
const COOLDOWN_STOPS = 3;
/** Count centres that fit even on a narrow phone, independent of layout. */
const CROWD_EDGE = 250;

function register(s: FuryState, side: Side) {
  const taps = (s.pony.flurry ??= []);
  for (let i = taps.length - 1; i >= 0; i -= 1) {
    const tap = taps[i];
    if (!tap || s.step - tap.tick >= REPEAT_TICKS) break;
    if (tap.side === side) return false;
  }
  if (taps.length === TAPS) taps.shift();
  taps.push({ tick: s.step, side });
  return true;
}

function expire(s: FuryState) {
  const taps = s.pony.flurry;
  if (!taps) return;
  while (taps[0] && s.step - taps[0].tick > WINDOW_TICKS) taps.shift();
  if (taps.length === 0) delete s.pony.flurry;
}

function rapid(s: FuryState) {
  let pressed = false;
  for (const button of s.inbox) {
    const side = pressedLeg(button);
    if (side && register(s, side)) pressed = true;
  }
  const recent = s.pony.flurry;
  if (!pressed || recent?.length !== TAPS) return false;
  let left = 0;
  for (const tap of recent) if (tap.side === -1) left += 1;
  return left >= 2 && TAPS - left >= 2;
}

function surrounded(s: FuryState) {
  let count = 0;
  let left = false;
  let right = false;
  for (const e of s.enemies) {
    if (e.crossed || e.kind === 'boss' || e.d > CROWD_EDGE) continue;
    count += 1;
    if (e.x < 0) left = true;
    if (e.x > 0) right = true;
  }
  return count >= 4 && left && right;
}

function clearToLaunch(s: FuryState) {
  const power = s.meter;
  return (
    !power.armed &&
    !power.special &&
    power.copyAt === 0 &&
    s.time >= power.sweep.until &&
    !s.enemies.some(bystander)
  );
}

/** Count real presses and the crowd before either leg can empty its lane. */
export function primeDetonation(s: FuryState) {
  if (s.phase !== 'wave') return false;
  if (s.pony.flurry) expire(s);
  if (s.inbox.length === 0) return false;
  if (s.tutorial === true && s.stop === 0 && s.wave === 0) return false;
  const last = s.tally.lastDetonationStop;
  if (last !== undefined && s.stop - last < COOLDOWN_STOPS) return false;
  return rapid(s) && clearToLaunch(s) && surrounded(s);
}

/** A real hit earns the jump unless the same input just armed or fired a weapon. */
export function launchDetonation(s: FuryState) {
  if (!clearToLaunch(s)) return;
  delete s.pony.flurry;
  s.meter.detonationTick = s.step;
  s.tally.lastDetonationStop = s.stop;
  s.events.push({ type: 'detonation', stage: 'launch' });
}

/** Even a shot pitched this very tick gets caught before contact on touchdown. */
export function stepDetonation(s: FuryState) {
  const start = s.meter.detonationTick;
  if (start === undefined || s.step - start < DETONATION_TICKS) return;
  delete s.meter.detonationTick;
  s.events.push({ type: 'detonation', stage: 'land' });
  purge(s, 'detonation');
}
