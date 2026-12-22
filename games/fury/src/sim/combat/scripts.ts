import {
  closeOpening,
  counterPitch,
  reachSpan,
  setAttack,
  tradesRails,
} from './boss/replies';
import { hireEscort } from './boss/staff';
import { CIRCUIT, circuitLength } from '../content/worlds';
import { loadPanel, firePanel } from '../chart/rampart';
import { openingHelmet } from './carry';
import { PERCH, wound } from './blast';
import { entryTime, orderChart, THROW_FROM } from '../chart/compose';
import { approachOf, flipOver, lungeSpan, nextBeat, placeEnemy } from './paths';
import { bossAmmo, realmAt } from '../content/realms';
import { bossAct } from '../content/bosses';
import { beforeDeadline, STRIKE } from '../tuning';
import type { Enemy, FuryState, Note, Side } from '../types/types';

/** Fills the fields every live attacker carries beyond its chart note. */
export function enlist(
  s: FuryState,
  note: Omit<Enemy, 'uid' | 'born' | 'x' | 'y' | 'd' | 'shove' | 'maxHp'>,
): Enemy {
  s.uid += 1;
  const enemy: Enemy = {
    ...note,
    uid: s.uid,
    born: s.time,
    x: 0,
    y: 0,
    d: 0,
    shove: null,
    maxHp: note.hp,
  };
  placeEnemy(enemy, s.time);
  s.enemies.push(enemy);
  s.events.push({ type: 'spawn', uid: enemy.uid });
  return enemy;
}

/** Release due notes at the edge of the field, preserving their scheduled strike time. */
export function spawnDue(s: FuryState) {
  let note = s.chart[0];
  while (note && entryTime(note) <= s.time) {
    s.chart.shift();
    const stop = note.kind === 'thrower' ? THROW_FROM : STRIKE;
    enlist(s, {
      ...note,
      at: note.at + (stop - STRIKE) / note.v,
      path: { type: approachOf(note.kind) },
      next: 0,
      owner: 0,
      crossed: false,
      count: 0,
    });
    note = s.chart[0];
  }
}

function loadedBarrel(e: Enemy) {
  if (e.kind !== 'boss') return null;
  const act = bossAct(e.actor);
  return e.ammo === 1 && act.second ? act.second : act.muzzle;
}

/** Only the first Sun throws a scale copy of itself. The others have their own eggs. */
function throwShot(s: FuryState, e: Enemy, arrive: number, span: number) {
  const solar = e.actor === 'sun';
  const nozzle = loadedBarrel(e);
  const from = nozzle ? PERCH - nozzle.inset : THROW_FROM;
  const shot = enlist(s, {
    at: arrive,
    side: e.side,
    kind: 'shot',
    actor: nozzle ? bossAmmo(e.actor) : realmAt(s.route, s.stop).shot,
    v: (from - STRIKE) / span,
    hp: 1,
    flips: 0,
    ammo: 0,
    cloak: false,
    wait: false,
    size: solar ? 0.3 : 1,
    path: nozzle
      ? {
          type: 'lob',
          span,
          apex: nozzle.apex,
          height: nozzle.height,
          skip: nozzle.skip,
          ...(nozzle.flight ? { flight: nozzle.flight } : {}),
        }
      : { type: 'lob', span, apex: 190 },
    next: 0,
    ...(firePanel(s, e) || openingHelmet(s.stop, e) ? { hard: true } : {}),
    owner: e.uid,
    crossed: false,
    count: 0,
  });
  s.events.push({ type: 'shot', uid: shot.uid, owner: e.uid });
}

/** Seconds a lobbed shot is in the air: long enough to see it coming. */
export function lobSpan(beat: number) {
  return Math.max(0.9, beat * 2.5);
}

/** A thrower plants itself, lobs its ammunition on the beat, then charges. */
function stepThrower(s: FuryState, e: Enemy) {
  const beat = s.grid.beat;
  if (e.path.type === 'march' && e.ammo > 0 && e.d <= THROW_FROM) {
    e.path = { type: 'hold', d: THROW_FROM };
    e.next = nextBeat(s.grid, s.time + lobSpan(beat) + beat * 0.4);
    return;
  }
  if (e.path.type !== 'hold') return;
  const span = lobSpan(beat);
  if (e.ammo > 0 && s.time >= e.next - span) {
    throwShot(s, e, e.next, span);
    e.ammo -= 1;
    e.next += beat * 2;
    return;
  }
  if (e.ammo > 0 || s.time < e.next - beat) return;
  e.path = { type: 'march' };
  e.at = nextBeat(s.grid, s.time + beat * 2);
  e.v = (THROW_FROM - STRIKE) / (e.at - s.time);
}

/** Leave one thumb a fifth of a second even after rounding to a tick. */
const BOOKING_GAP = 0.205;
const WINDUP_LEAD = 0.22;

function near(note: Note, side: Side, at: number) {
  return note.side === side && Math.abs(note.at - at) < BOOKING_GAP;
}

function busy(s: FuryState, side: Side, at: number) {
  return (
    s.enemies.some((e) => !e.parade && near(e, side, at)) ||
    s.chart.some((n) => near(n, side, at))
  );
}

/** Only an extra still offstage can change sides or take a later beat. */
function makeWay(s: FuryState, boss: Enemy, at: number) {
  const far: Side = boss.side === 1 ? -1 : 1;
  for (const note of s.chart) {
    if (!near(note, boss.side, at)) continue;
    if (!busy(s, far, note.at)) {
      note.side = far;
      continue;
    }
    let later = at + s.grid.beat;
    while (busy(s, boss.side, later)) later += s.grid.beat;
    note.at = later;
  }
  orderChart(s.chart, s.time);
}

function blocksAttack(e: Enemy, boss: Enemy, at: number) {
  if (e === boss || e.parade) return false;
  if (e.job && e.path.type === 'arc')
    return e.path.to * boss.side > 0 && Math.abs(e.at - at) < BOOKING_GAP;
  if (near(e, boss.side, at)) return true;
  // The next barrel or charge cannot pass a shot still flying down its lane.
  return (
    e.kind === 'shot' &&
    e.owner === boss.uid &&
    e.side === boss.side &&
    e.at > at
  );
}

/** A packed chorus must not leave a thrown egg hanging in the air for five seconds. */
function quietBeat(s: FuryState, boss: Enemy, after: number) {
  // Later circuits keep even an intercepted round’s beat reserved.
  const earliest =
    s.stop >= circuitLength(s.route)
      ? Math.max(after, boss.at + BOOKING_GAP)
      : after;
  let at = nextBeat(s.grid, earliest);
  while (s.enemies.some((e) => blocksAttack(e, boss, at))) at += s.grid.beat;
  if (!s.chart.some((n) => near(n, boss.side, at))) return at;
  const next = at + s.grid.beat;
  if (!busy(s, boss.side, next)) return next;
  makeWay(s, boss, at);
  return at;
}

function interrupted(s: FuryState, e: Enemy) {
  const hit = e.intercepted;
  if (!hit) return false;
  if (wound(s, e, hit.damage, hit.cause, hit.grade, hit.chain)) return true;
  delete e.intercepted;
  return false;
}

/** Each round is booked separately, including the second of a pair. */
function pitch(s: FuryState, e: Enemy) {
  if (e.count === 0) e.count = 1;
  const hit = e.intercepted;
  if (interrupted(s, e)) return;
  const beat = s.grid.beat;
  const at = quietBeat(s, e, s.time + lobSpan(beat));
  if (s.stop >= circuitLength(s.route)) e.at = at;
  throwShot(s, e, at, at - s.time);
  // Cracking the last shell on entry knocks the second egg out of the queue.
  e.ammo = hit && e.hard ? 0 : e.ammo - 1;
  e.next = s.time + beat;
}

/** Hops over the pony to the far perch. */
function hop(s: FuryState, e: Enemy, hurry: boolean) {
  const beat = s.grid.beat;
  const span = beat * (hurry ? 1.5 : 2);
  flipOver(e, s.time, span, PERCH);
  e.next = s.time + span;
}

/** Hurrying shortens recovery, never a charge's tell or the charge itself. */
function lunge(s: FuryState, e: Enemy, rest: number, at?: number) {
  const span = reachSpan(e, lungeSpan(s.stop));
  e.at = at ?? quietBeat(s, e, s.time + span + WINDUP_LEAD);
  e.v = (PERCH - STRIKE) / span;
  e.path = { type: 'lunge', d: PERCH, span };
  e.next = e.at + s.grid.beat * rest;
  s.events.push({ type: 'windup', uid: e.uid, at: e.at });
}

/** Two fully-grown arses do not fit on the same perch. */
function otherPerchFree(s: FuryState, boss: Enemy) {
  // A duellist caught in the press still occupies its half of the ring.
  return !s.duel && !s.enemies.some((e) => e !== boss && e.kind === 'boss');
}

/** A short recovery can run out while the performer is still sliding back. */
function readyAtPerch(s: FuryState, e: Enemy) {
  if (e.path.type !== 'hold' || beforeDeadline(s.time, e.next)) return false;
  return !e.shove || e.d === PERCH;
}

function sendCrew(s: FuryState, e: Enemy, due: number, pace: number) {
  const front = hireEscort(s, e, false, due, pace);
  if (!front) return false;
  enlist(s, front);
  const rear = hireEscort(s, e, true, due, pace);
  if (rear) enlist(s, rear);
  return true;
}

function firstAttack(s: FuryState, e: Enemy) {
  const beat = s.grid.beat;
  const theft = e.bout?.move === 'steal' && e.actor === 'organCart';
  const lead = lobSpan(beat) + (theft ? 2 * beat : 0);
  return quietBeat(s, e, s.time + lead);
}

function physical(s: FuryState, e: Enemy) {
  const first = e.count === 0;
  e.count++;
  if (first && interrupted(s, e)) return;
  const opening = first ? firstAttack(s, e) : undefined;
  const due = opening ?? s.time + 0.9;
  const approach = PERCH - bossAct(e.actor).muzzle.inset - STRIKE;
  const pace = approach / (due - s.time);
  const front = sendCrew(s, e, due, pace);
  setAttack(s, e);
  const after = front ? quietBeat(s, e, due + 0.64) : opening;
  const hurry = s.stop > 0 && e.hp <= e.maxHp / 2;
  lunge(s, e, hurry ? 0.4 : 0.8, after);
  // A lunge overruns at 30% and a lob at 60%. Give the opening
  // contact its old final speed all the way to the pony's heels.
  if (first && !front) e.v = pace * 2;
}

function stepBoss(s: FuryState, e: Enemy) {
  if (!readyAtPerch(s, e)) return;
  if (e.ammo > 0) return pitch(s, e);
  if (e.count && loadPanel(s, e)) return;
  if (otherPerchFree(s, e) && tradesRails(e, s.time)) return hop(s, e, true);
  if (e.bout) {
    if (!counterPitch(s, e)) physical(s, e);
    return;
  }
  nextAct(s, e);
}

function nextAct(s: FuryState, e: Enemy) {
  const moves = bossAct(e.actor).moves;
  const move = moves[(e.count - 1) % moves.length];
  const hurry = s.stop > 0 && e.hp <= e.maxHp / 2;
  e.count += 1;
  if (move === 'pitch' || move === 'pair') {
    e.ammo = move === 'pair' ? 2 : 1;
    e.next = s.time + s.grid.beat;
    return;
  }
  if (move === 'cross' && otherPerchFree(s, e)) return hop(s, e, hurry);
  lunge(s, e, hurry ? 0.4 : 0.8);
}

// Both opening barrels keep their original deadlines. An early knockout or
// a pig left on stage keeps the ordinary routine, including all its escorts.
function inviteDuel(s: FuryState, cast: Enemy[]) {
  if (cast.length !== 2 || cast.some((e) => e.count > 1)) return false;
  if (s.enemies.some((e) => e.kind === 'pinata')) return false;
  if (s.chart.some((n) => n.kind === 'pinata')) return false;
  if (cast.some((e) => !e.count || e.ammo > 0)) return true;
  s.duel = 'opening';
  s.chart.length = 0;
  return true;
}

const CHARGES_PER_VOLLEY = 3;

// The first reload is a spare barrel. After that both reload, trading the
// first shot on each volley. Only the temporary billing changes order.
function reloadDuel(s: FuryState, cast: Enemy[], charges: number) {
  s.duel = 'charging';
  if (charges % (2 * CHARGES_PER_VOLLEY) === 0) cast.reverse();
  let at = nextBeat(s.grid, s.time + 0.5 * s.grid.beat);
  let loaded = false;
  for (const e of cast) {
    if (charges === 1 && !bossAct(e.actor).second) continue;
    e.ammo = 1;
    e.next = at;
    at += s.grid.beat;
    loaded = true;
  }
  return loaded;
}

function backAtRail(s: FuryState, e: Enemy) {
  return (
    e.path.type === 'hold' &&
    e.d === PERCH &&
    s.time + 1e-7 >= e.next &&
    e.ammo === 0
  );
}

function chargeTogether(s: FuryState, cast: Enemy[]) {
  let after = s.time;
  let longest = 0;
  for (const e of cast) {
    e.count++;
    setAttack(s, e);
    longest = Math.max(longest, reachSpan(e, lungeSpan(s.stop)));
    after = Math.max(after, s.time + longest + WINDUP_LEAD, e.at + BOOKING_GAP);
  }
  let at = nextBeat(s.grid, after);
  while (cast.some((e) => s.enemies.some((n) => blocksAttack(n, e, at))))
    at += s.grid.beat;
  for (const e of cast) {
    lunge(s, e, 0.18, at);
    // Keep both windups. After the mark the press closes at the slower jaw's speed.
    e.v = (PERCH - STRIKE) / longest;
  }
}

function loadDuel(s: FuryState, cast: Enemy[], lead: Enemy) {
  if (s.duel === 'opening') return cast.some((e) => counterPitch(s, e));
  return s.duel === 'reload' && reloadDuel(s, cast, lead.count - 1);
}

// Five stops walk the feature around the twelve-stop bill.
function stepDuel(s: FuryState, live: Enemy[]) {
  const offset = s.stop - 3 * CIRCUIT;
  if (s.phase !== 'boss' || offset < 0 || offset % 5 !== 0) return false;
  const cast = live.filter((e) => e.kind === 'boss');
  if (!s.duel) return inviteDuel(s, cast);
  const lead = cast[0];
  if (!lead || cast.length !== 2) return false;
  if (!cast.every((e) => backAtRail(s, e))) return true;
  // The opening exchange accounts for the first count. Only joint charges
  // advance it while both are in the press.
  if (loadDuel(s, cast, lead)) return true;
  if (s.duel === 'opening' || lead.count % CHARGES_PER_VOLLEY === 0)
    s.duel = 'reload';
  chargeTogether(s, cast);
  return true;
}

/** Runs the attackers that follow a routine instead of simply walking in. */
export function stepScripts(s: FuryState) {
  const live = [...s.enemies];
  const pairing = stepDuel(s, live);
  for (const e of live) {
    if (e.kind === 'thrower') stepThrower(s, e);
    else if (e.kind === 'boss') {
      closeOpening(s, e, PERCH);
      if (!pairing || e.ammo > 0 || e.count === 0) stepBoss(s, e);
    }
  }
}
