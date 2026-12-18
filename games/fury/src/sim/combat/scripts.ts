import { PERCH } from './blast';
import { THROW_FROM } from '../chart/compose';
import { flipOver, lungeSpan, nextBeat, placeEnemy } from './paths';
import { bossAt, realmAt } from '../content/realms';
import { STRIKE } from '../tuning';
import type { Enemy, FuryState } from '../types/types';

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

/** Lobs a shot at the pony. The sun has no junk to throw, only children. */
function throwShot(s: FuryState, e: Enemy, arrive: number, span: number) {
  const solar = e.actor === 'sun';
  const shot = enlist(s, {
    at: arrive,
    side: e.side,
    kind: 'shot',
    actor: solar ? 'sun' : realmAt(s.route, s.stop).shot,
    v: (THROW_FROM - STRIKE) / span,
    hp: 1,
    flips: 0,
    ammo: 0,
    cloak: false,
    wait: false,
    size: solar ? 0.3 : 1,
    path: { type: 'lob', span, apex: 190 },
    next: 0,
    owner: e.uid,
    crossed: false,
    count: 0,
  });
  s.events.push({ type: 'shot', uid: shot.uid, owner: e.uid });
}

/** Seconds a lobbed shot is in the air: long enough to see it coming. */
function lobSpan(beat: number) {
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

/** How a boss fights. Each world's boss has one of three habits. */
export type BossStyle = 'brute' | 'pitcher' | 'acrobat';

const STYLES = ['pitcher', 'acrobat', 'brute'] as const;

/** The first two bosses only lunge; after that the habits take turns. */
export function bossStyle(stop: number): BossStyle {
  if (stop < 2) return 'brute';
  return STYLES[(stop - 2) % STYLES.length] ?? 'brute';
}

/** Lobs the next shot of a volley so that it lands on its beat. */
function pitch(s: FuryState, e: Enemy) {
  const beat = s.grid.beat;
  const span = lobSpan(beat);
  if (s.time < e.next - span) return;
  throwShot(s, e, e.next, span);
  e.ammo -= 1;
  e.next += beat * (e.ammo > 0 ? 1 : 3);
}

/** Loads a volley: junk to kick back, one piece a beat. */
function loadVolley(s: FuryState, e: Enemy, enraged: boolean) {
  const beat = s.grid.beat;
  e.ammo = 2 + (enraged ? 1 : 0) + (s.stop >= 8 ? 1 : 0);
  const from = nextBeat(s.grid, s.time + lobSpan(beat) + beat * 0.5);
  e.next = quietBeat(s, e, from);
}

/** The first beat from `from` on which nobody else is due to arrive. */
function quietBeat(s: FuryState, boss: Enemy, from: number) {
  const beat = s.grid.beat;
  const busy = (at: number) =>
    s.chart.some((note) => Math.abs(note.at - at) < beat * 0.4) ||
    s.enemies.some((e) => e !== boss && Math.abs(e.at - at) < beat * 0.4);
  let at = from;
  for (let tries = 0; tries < 4 && busy(at); tries += 1) at += beat;
  return at;
}

/** Hops over the pony to the far perch. */
function hop(s: FuryState, e: Enemy, hurry: boolean) {
  const beat = s.grid.beat;
  const span = beat * (hurry ? 1 : 2);
  flipOver(e, s.time, span, PERCH);
  e.next = nextBeat(s.grid, s.time + span + beat * 0.5);
}

/** Rears back, then lunges onto a beat nobody else is using. */
function lunge(s: FuryState, e: Enemy, hurry: boolean) {
  const beat = s.grid.beat;
  const lead = beat * (hurry ? 1 : 2);
  e.at = quietBeat(s, e, nextBeat(s.grid, s.time + lead - 0.01));
  const span = lungeSpan(s.stop);
  e.v = (PERCH - STRIKE) / span;
  e.path = { type: 'lunge', d: PERCH, span };
  e.next = e.at + lead;
  s.events.push({ type: 'windup', uid: e.uid, at: e.at });
}

/** What a boss does on its nth action. An acrobat hops twice as often. */
function bossMove(style: BossStyle, count: number) {
  if (count % (style === 'acrobat' ? 2 : 3) === 0) return 'hop';
  return style === 'pitcher' && count % 3 === 1 ? 'volley' : 'lunge';
}

/** A guest boss keeps the habit it had in its own world. */
function styleOf(s: FuryState, e: Enemy) {
  const host = e.actor === bossAt(s.route, s.stop).actor;
  return bossStyle(host ? s.stop : s.stop - 1);
}

/**
 * A boss acts from its perch: it lunges onto a beat, hops to the other side,
 * or lobs a volley of junk to kick back. Below half health it hurries.
 */
function stepBoss(s: FuryState, e: Enemy) {
  if (e.path.type !== 'hold') return;
  if (e.ammo > 0) {
    pitch(s, e);
    return;
  }
  if (s.time < e.next) return;
  const enraged = s.stop > 0 && e.hp <= e.maxHp / 2;
  e.count += 1;
  const move = bossMove(styleOf(s, e), e.count);
  if (move === 'hop') hop(s, e, enraged);
  else if (move === 'volley') loadVolley(s, e, enraged);
  else lunge(s, e, enraged);
}

/** Runs the attackers that follow a routine instead of simply walking in. */
export function stepScripts(s: FuryState) {
  const live = [...s.enemies];
  for (const e of live) {
    if (e.kind === 'thrower') stepThrower(s, e);
    else if (e.kind === 'boss') stepBoss(s, e);
  }
}
