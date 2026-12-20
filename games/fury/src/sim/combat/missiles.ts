import { deflects, explode, wound } from './blast';
import { pressDamage } from './venue';
import { underHooves } from './wheel';
import { visiblePrey } from '../gear/crew';
import { bystander, jackpot, slay, unseat } from './slay';
import { BLAST, DRIVE_SPAN, depthOrder, DRIVE_SPEED, STEP } from '../tuning';
import type { Cause, Enemy, FuryState, Missile } from '../types/types';

/** Units per second: a bomb is slow enough to watch, a fart slower still. */
const SPEEDS: Record<Missile['kind'], number> = {
  drive: DRIVE_SPEED,
  bomb: 900,
  gas: 520,
  bale: 970,
  shadow: DRIVE_SPEED,
  wheel: 1220,
};

function bowlable(s: FuryState, e: Enemy, m: Missile) {
  if (m.kind === 'bale')
    return (
      (e.kind === 'grunt' || e.kind === 'runner') && !e.hard && underHooves(e)
    );
  if (m.cause === 'rampage') return underHooves(e);
  if (m.actor === 'gutterBall') return e.actor === 'pulletPin';
  if (e.y >= 130) return false;
  if (m.kind === 'gas' || m.cause === 'gadget') return visiblePrey(s, e);
  if (bystander(e) || e.kind === 'shot') return false;
  return e.path.type !== 'arc';
}

function retire(s: FuryState, m: Missile) {
  const index = s.missiles.indexOf(m);
  if (index >= 0) s.missiles.splice(index, 1);
}

function detonate(s: FuryState, m: Missile, d: number) {
  retire(s, m);
  explode(s, m.side, d, BLAST * (m.big ? 1.35 : 1));
}

/** Only a planted strike or return carries the armor-breaking wake. @hot */
export function chargedDrive(m: Missile) {
  return m.big && m.kind === 'drive' && m.cause !== 'trick';
}

function impact(s: FuryState, m: Missile, e: Enemy, cause: Cause) {
  const sweep = s.meter.special;
  const caught = m.specialAtHit === sweep?.atHit ? sweep?.caught : undefined;
  if (caught?.includes(e.uid)) return 0;
  const charged = chargedDrive(m);
  if (charged) {
    if (e.hard) e.hard = false;
    if (e.riders) unseat(s, e, cause, true);
  }
  if (deflects(s, e, cause)) return 0;
  caught?.push(e.uid);
  return pressDamage(s, m, e) + (charged ? 1 : 0);
}

function collision(s: FuryState, m: Missile, e: Enemy, cause: Cause) {
  if (cause !== 'drive' && cause !== 'rampage') return;
  if (m.actor === 'gutterBall') return;
  const { uid, side, x, y } = e;
  s.events.push({
    type: 'bowled',
    source: m.uid,
    uid,
    side,
    x,
    y,
    chain: m.chain,
  });
}

/** Knocks one attacker down with a line drive. A boss stops the body dead. */
function bowl(s: FuryState, m: Missile, e: Enemy) {
  if (e.kind === 'boss') {
    m.pierce = 0;
    return;
  }
  const cause = m.cause ?? (m.kind === 'gas' ? 'gas' : 'drive');
  const damage = impact(s, m, e, cause);
  if (!damage) return;
  m.chain += 1;
  m.pierce -= 1;
  collision(s, m, e, cause);
  if (e.kind === 'bomber') {
    slay(s, e, cause, 'perfect', m.chain);
    const crew = cause === 'gas' || cause === 'gadget';
    explode(s, m.side, e.d, BLAST, true, crew ? 'gadget' : 'blast');
    return;
  }
  wound(s, e, damage, cause, 'perfect', m.chain);
  if (m.actor === 'gutterBall' && m.chain === 4) jackpot(s, 'strike', e.x);
}

/** Rubber bones: a spent drive comes back along the other side. */
function finish(s: FuryState, m: Missile) {
  retire(s, m);
  if (m.kind === 'bomb') {
    explode(s, m.side, m.d, BLAST * (m.big ? 1.35 : 1));
    return;
  }
  if (
    !s.mods.rubber ||
    m.specialAtHit !== undefined ||
    m.bounced ||
    m.kind === 'gas' ||
    m.actor === 'gutterBall'
  )
    return;
  s.missiles.push({
    ...m,
    side: m.side === 1 ? -1 : 1,
    d: 60,
    end: 60 + DRIVE_SPAN * s.mods.driveSpan,
    pierce: s.mods.pierce,
    bounced: true,
  });
}

// A shove can run alongside a drive. A second hit needs a second crossing.
// Only a fresh arrival still needs its approach speed for the entry step.
function met(e: Enemy, from: number, to: number) {
  if (e.d > to) return false;
  if (e.previousD === undefined) return e.d > from - e.v * STEP;
  return e.previousD > from;
}

// The far edge of the track is still visible after camera shake on a short phone.
const OUTFIELD = 372;

/** The wake and the collision tip share the whole roll, including the rubber return. @hot */
export function drivePosition(m: Missile, travel = m.d) {
  const turn = m.turn;
  if (!turn || travel <= turn) return travel;
  if (m.end <= OUTFIELD) return Math.min(travel, m.end);
  if (travel >= m.end) return OUTFIELD;
  // Blend into the bend over the first fifth so the body doesn't jolt.
  const t = (travel - turn) / (m.end - turn);
  const bend = t < 0.2 ? 2.5 * t * t : t - 0.1;
  return travel - ((m.end - OUTFIELD) * bend) / 0.9;
}

function crossed(s: FuryState, m: Missile) {
  const from = drivePosition(m);
  m.d += SPEEDS[m.kind] * STEP;
  if (
    m.specialAtHit !== undefined ||
    m.kind === 'bale' ||
    m.cause === 'rampage'
  )
    m.d = Math.min(m.d, m.end);
  const to = drivePosition(m);
  return s.enemies
    .filter((e) => e.side === m.side && met(e, from, to) && bowlable(s, e, m))
    .sort((a, b) => depthOrder(a.d, b.d));
}

function advance(s: FuryState, m: Missile) {
  for (const e of crossed(s, m)) {
    if (!s.enemies.includes(e)) continue;
    if (m.kind === 'bomb') {
      detonate(s, m, e.d);
      return;
    }
    bowl(s, m, e);
    if (m.pierce <= 0) break;
  }
  if (m.d >= m.end || m.pierce <= 0) finish(s, m);
}

/** Moves every kicked body and bomb one step through the queue behind it. */
export function stepMissiles(s: FuryState) {
  if (!s.missiles.length) return;
  const live = [...s.missiles];
  for (const m of live) if ((m.rollAt ?? 0) <= s.time) advance(s, m);
}
