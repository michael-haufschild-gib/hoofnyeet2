import { circuitLength } from '../content/worlds';
import { wound } from './blast';
import { knockBack, placeEnemy } from './paths';
import { bystander } from './slay';
import { venueAt } from '../content/venues';
import { depthOrder, STEP } from '../tuning';
import type { StageAction, StageWind } from '../types/stage';
import type { Enemy, FuryState, Missile, Note, Side } from '../types/types';

/** Keep secondary contact points inside a portrait lane. */
const EDGE = 300;
const GUST_REACH = 286;

/** A replacement in an ordinary marching slot. */
export function isResident(e: Enemy) {
  return (
    e.kind === 'bearer' ||
    e.kind === 'tandem' ||
    e.kind === 'spring' ||
    e.kind === 'bellows'
  );
}

/** Pin the effect to the body the player saw, even when it died on this tick. */
export function stageContact(
  s: FuryState,
  action: StageAction,
  source: number,
  e: Enemy,
) {
  const { uid, side, x, y } = e;
  s.events.push({ type: 'stage', action, source, uid, side, x, y });
}

/** See a rider rise on entering the lane, on the very same path the view samples. */
export function advanceEntrant(s: FuryState, e: Enemy) {
  const d = e.d;
  placeEnemy(e, s.time);
  if (e.lift && d > EDGE && e.d <= EDGE) stageContact(s, 'lift', e.uid, e);
}

/** The first real impact trips the jaws once. Even a light body comes out with an extra hit. */
export function pressDamage(s: FuryState, m: Missile, e: Enemy) {
  if (m.specialAtHit !== undefined) return 1;
  if (m.kind !== 'drive' || m.bounced || m.cause || m.actor === 'gutterBall')
    return 1;
  if (m.chain !== 1 || e.d > EDGE || s.phase !== 'wave') return 1;
  if (venueAt(s.route, s.stop).physics !== 'press') return 1;
  m.pierce += 1;
  stageContact(s, 'press', m.uid, e);
  return 3;
}

function launches(s: FuryState, e: Enemy) {
  return s.missiles.find((m) => m.uid === e.uid && m.kind === 'drive');
}

function linked(first: Enemy, e: Enemy) {
  return (
    e !== first &&
    e.kind === 'tandem' &&
    e.side === first.side &&
    e.link === first.link
  );
}

/** When a cleave took both ends, the taut cord whips the rear missile farther. */
function sling(s: FuryState, first: Enemy, second: Enemy) {
  if (first.uid > second.uid) return;
  const front = depthOrder(first.d, second.d) <= 0 ? first : second;
  const back = front === first ? second : first;
  const body = launches(s, back);
  if (!body) return;
  body.end += 90;
  stageContact(s, 'yank', front.uid, back);
}

function yank(s: FuryState, first: Enemy, struck: Enemy[]) {
  if (first.link === undefined) return;
  const also = struck.find((e) => linked(first, e));
  if (also) return sling(s, first, also);
  const mate = s.enemies.find((e) => linked(first, e));
  if (!mate || mate.d > 290 || mate.hp <= 0) return;
  if (wound(s, mate, 1, 'drive', 'good', 2))
    stageContact(s, 'yank', first.uid, mate);
}

/** Tinned frontmen double as pucks for the press. Their extra travel stacks with Pinball. */
function flatten(s: FuryState, first: Enemy) {
  if (first.kind !== 'grunt' || !first.hard || first.d > EDGE) return;
  const body = launches(s, first);
  if (!body) return;
  body.end += 90;
  stageContact(s, 'press', first.uid, first);
}

function pop(s: FuryState, side: Side, source: number) {
  let shot: Enemy | undefined;
  for (const e of s.enemies) {
    if (e.kind !== 'shot' || e.side !== side || e.d > EDGE || e.born >= s.time)
      continue;
    if (!shot || depthOrder(e.d, shot.d) < 0) shot = e;
  }
  if (!shot || !wound(s, shot, 1, 'drive', 'good', 2)) return false;
  stageContact(s, 'pop', source, shot);
  return true;
}

const WAKE_TICKS = Math.round(0.4 / STEP);

function blow(s: FuryState, e: Enemy, action: StageWind['action']) {
  const side = e.side;
  s.wind ??= {};
  const current = s.wind[side];
  if (action === 'gust' && current?.action === 'shove') return;
  s.wind[side] = {
    action,
    source: e.uid,
    from: e.d,
    untilTick: s.step + WAKE_TICKS,
  };
}

function squeeze(s: FuryState, glove: Enemy) {
  if (s.wind) delete s.wind[glove.side];
  if (!pop(s, glove.side, glove.uid)) blow(s, glove, 'shove');
}

function machinery(s: FuryState, first: Enemy) {
  const { physics } = venueAt(s.route, s.stop);
  if (physics === 'press') return flatten(s, first);
  const hits = s.tally.hits - s.checkpoint.tally.hits;
  if (physics === 'gust' && hits % 4 === 1 && !bystander(first))
    blow(s, first, 'gust');
}

/** Direct blows and real shot returns have priority over links and stray puffs of air. */
export function releaseAct(s: FuryState, first: Enemy, struck: Enemy[]) {
  if (s.phase !== 'wave' || s.stop < circuitLength(s.route)) return;
  for (const e of struck) if (e.kind === 'tandem') yank(s, e, struck);
  const glove = struck.find((e) => e.kind === 'bellows');
  if (glove) squeeze(s, glove);
  else machinery(s, first);
}

function behind(e: Enemy, side: Side, from: number) {
  if (e.side !== side || e.d <= from || e.d > GUST_REACH) return false;
  if (e.shove || e.cloak || e.lift || e.crossed) return false;
  if (e.path.type !== 'march' || e.kind === 'tandem') return false;
  return e.kind === 'grunt' || e.kind === 'tank' || isResident(e);
}

function blocks(n: Note, e: Enemy, next: number) {
  if (n === e || n.side !== e.side || n.kind === 'pinata') return false;
  return n.at >= e.at - 1e-7 && n.at < next + 0.05;
}

function recoilAt(s: FuryState, e: Enemy) {
  const next = e.at + Math.min(55, 340 - e.d) / e.v;
  for (const x of s.enemies) if (blocks(x, e, next)) return 0;
  for (const n of s.chart) if (blocks(n, e, next)) return 0;
  return next;
}

/** A gust only delays a visible marcher when its neighbours can spare the room. */
function shove(s: FuryState, side: Side, w: StageWind) {
  let target: Enemy | undefined;
  for (const e of s.enemies) {
    if (!behind(e, side, w.from)) continue;
    if (!target || depthOrder(e.d, target.d) < 0) target = e;
  }
  if (!target) return false;
  const next = recoilAt(s, target);
  if (!next) return false;
  knockBack(target, s.time, next);
  stageContact(s, w.action, w.source, target);
  return true;
}

function spent(s: FuryState, side: Side, w: StageWind) {
  if (s.phase !== 'wave' || s.step > w.untilTick) return true;
  if (w.action === 'shove' && pop(s, side, w.source)) return true;
  return shove(s, side, w);
}

const SIDES: readonly Side[] = [-1, 1];

/** Catch the next visible arrival if a rampaging hoof cleared the entire lane. */
export function stepWind(s: FuryState) {
  if (!s.wind) return;
  for (const side of SIDES) {
    const w = s.wind[side];
    if (w && spent(s, side, w)) delete s.wind[side];
  }
  if (!s.wind[-1] && !s.wind[1]) delete s.wind;
}
