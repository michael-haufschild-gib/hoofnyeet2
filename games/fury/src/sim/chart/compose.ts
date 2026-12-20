import { districtOf } from '../content/worlds';
import { GUESTS, guestShare } from '../gear/tourists';
import { approachOf, leadTime } from '../combat/paths';
import {
  BONUS,
  PHRASES,
  RUSHES,
  type Hit,
  type Phrase,
  type Role,
} from './phrases';
import type { RealmDef } from '../content/companies';
import type { ActorId } from '../content/roster';
import { BANK_FLIPS, SPAWN, STRIKE } from '../tuning';
import type { EnemyKind, FuryState, Grid, Note, Side } from '../types/types';

/** Hardest phrase tier a level may draw, for the first sixteen levels. */
const TIER_BY_LEVEL = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 6, 6, 7];

/** Characters who walk through and must not be kicked. */
const VIPS: readonly ActorId[] = ['rescue', 'smooch', 'stork'];

/** Worlds whose grunts can fade from view on the way in. */
const HAUNTED: readonly RealmDef['id'][] = ['afterlife', 'clock'];

/** How hard one wave is: phrase tier, walking speed and length in bars. */
export interface Challenge {
  tier: number;
  speed: number;
  bars: number;
}

/** Where the late speed-up levels off: a pace that can still be read. */
const FRENZY_CAP = 2;

/** Level, past the third sun, from which it creeps up again until it cannot. */
const OVERTIME = 140;

/** Level at which tin hats first turn up: one world after the dark one. */
const TIN_FROM = 48;

/** First wave after the second Sun. At 112 (level 30) four in five can wear a hat. */
const THIRD_TOUR = 92;

/** Extend the closing rush at levels 28 and 33. Overtime cuts healing instead. */
function closingBars(level: number) {
  if (level < 104 || level >= OVERTIME) return 0;
  return level < 124 ? 1 : 2;
}

/**
 * Share of attackers in a tin hat, by level. Past the speed cap this is what
 * keeps getting harder: nothing the pony owns kills them for it.
 */
export function tinHatShare(level: number) {
  if (level < TIN_FROM) return 0;
  const normal = Math.min(0.85, 0.1 + (level - TIN_FROM) * 0.00625);
  if (level < THIRD_TOUR) return normal;
  const late = Math.min(0.8, 0.375 + (level - THIRD_TOUR) * 0.02125);
  return Math.max(normal, late);
}

/**
 * Only movement stretches. The first three stages lead into the original
 * ten-stage delay. The late speed curve is applied after this conversion.
 */
function approachLevel(level: number) {
  const progress = Math.max(0, Math.min(1, (level - 6) / (THIRD_TOUR - 6)));
  return level - (THIRD_TOUR - 52) * progress;
}

/** The third sun still marks the start of overtime. */
function fullFrenzy(level: number) {
  const extra = Math.max(0, approachLevel(level) - 24);
  const early = Math.min(FRENZY_CAP, 1 + extra * 0.014);
  return early + Math.max(0, level - OVERTIME) * 0.005;
}

// The first wave of stage 20 scores 72. All three of its waves keep their
// old pace. From stage 21 only nine tenths of the extra speed carries over.
const STAGE_TWENTY = 72;
const BASE_PACE = fullFrenzy(STAGE_TWENTY);
function frenzy(level: number) {
  const pace = fullFrenzy(level);
  return level < STAGE_TWENTY + 4 ? pace : BASE_PACE + (pace - BASE_PACE) * 0.9;
}

/**
 * Share of the rank and file that bring a friend along, by level. On a second
 * lap of the tour the packs keep growing, since by then the pony is a tank.
 */
function hordeShare(level: number) {
  const first = Math.min(0.55, Math.max(0, level - 6) * 0.025);
  return Math.min(0.9, first + Math.max(0, level - 44) * 0.008);
}

/**
 * Packs: later levels send some grunts in with friends half a beat behind.
 * A PERFECT kick bowls the first through the rest; anything less means
 * kicking them one at a time.
 */
function addPacks(
  notes: Note[],
  level: number,
  beat: number,
  roll: () => number,
) {
  const share = hordeShare(level);
  if (share <= 0) return notes;
  const free = (note: Note, beats: number) =>
    !notes.some(
      (other) =>
        other.side === note.side &&
        Math.abs(other.at - note.at - beats * beat) < beat * 0.3,
    );
  const out: Note[] = [];
  for (const note of notes) {
    out.push(note);
    if (note.kind !== 'grunt' || roll() >= share || !free(note, 0.5)) continue;
    out.push({ ...note, at: note.at + beat / 2 });
    if (roll() < share * 0.5 && free(note, 1))
      out.push({ ...note, at: note.at + beat });
  }
  return out;
}

/** Keep fast tracks playing as long as slow ones, with space for a reply after the bank. */
function waveBars(level: number, beat: number) {
  if (level < 8) return 4;
  if (level < 16) return level % 2 === 0 ? 5 : 6;
  if (level < 24) return 6;
  // Difficulty 40 starts the first Sun's longer solo, 44 starts the second circuit.
  const span = level < 40 ? 11.6 : level < 44 ? 9.5 : 12.5;
  return Math.max(6, Math.round(span / (4 * beat))) + closingBars(level);
}

/**
 * Difficulty of a level, where a level is one wave and rises forever. Slow
 * music leaves more room between beats, so it draws denser phrases.
 */
export function challengeAt(level: number, beat: number): Challenge {
  const late = Math.min(8, 7 + Math.floor((level - 18) / 6));
  const slow = (beat > 0.44 ? 1 : 0) + (beat > 0.5 ? 1 : 0);
  return {
    tier: Math.min(8, (TIER_BY_LEVEL[level] ?? late) + (level > 1 ? slow : 0)),
    speed: Math.min(400, 170 + approachLevel(level) * 7) * frenzy(level),
    bars: waveBars(level, beat),
  };
}

interface Casting {
  realm: RealmDef;
  level: number;
  speed: number;
  roll: () => number;
}

function pick<T>(list: readonly T[], roll: () => number): T {
  const item = list[Math.floor(roll() * list.length)] ?? list[0];
  if (item === undefined) throw new Error('Empty casting list');
  return item;
}

const KIND_OF: Record<Role, EnemyKind> = {
  grunt: 'grunt',
  runner: 'runner',
  tank: 'tank',
  flyer: 'flyer',
  dodger: 'dodger',
  thrower: 'thrower',
  bomber: 'bomber',
  vip: 'vip',
  pinata: 'pinata',
};

/** Speed multiplier and ceiling for each role, relative to a marching grunt. */
const PACE: Record<Role, readonly [number, number]> = {
  grunt: [1, 360],
  runner: [1.9, 450],
  tank: [0.62, 220],
  flyer: [1.5, 430],
  dodger: [1, 340],
  thrower: [1, 300],
  bomber: [1, 360],
  vip: [0.6, 200],
  pinata: [1, 300],
};

/** Roles a tourist can fill: anyone who simply walks up and gets kicked. */
const GUEST_ROLES: readonly Role[] = ['grunt', 'runner', 'tank', 'dodger'];

function actorFor(role: Role, cast: Casting): ActorId {
  if (role === 'bomber') return 'tnt';
  if (role === 'vip') return pick(VIPS, cast.roll);
  if (role === 'pinata') return 'piggy';
  const share = GUEST_ROLES.includes(role) ? guestShare(cast.level) : 0;
  if (share > 0 && cast.roll() < share)
    return pick(GUESTS[cast.realm.id], cast.roll);
  return pick(cast.realm.cast[role], cast.roll);
}

/** Roles that never wear a tin hat: the ones not there to be killed. */
const BAREHEADED: readonly Role[] = ['vip', 'pinata'];

function tinHat(role: Role, cast: Casting) {
  const share = BAREHEADED.includes(role) ? 0 : tinHatShare(cast.level);
  return share > 0 && cast.roll() < share;
}

function noteFor(hit: Hit, at: number, side: Side, cast: Casting): Note {
  const [scale, ceiling] = PACE[hit.role];
  const haunted =
    HAUNTED.includes(districtOf(cast.realm.id)) && cast.level >= 10;
  const cloak = haunted && hit.role === 'grunt' && cast.roll() < 0.4;
  return {
    at,
    side,
    kind: KIND_OF[hit.role],
    actor: actorFor(hit.role, cast),
    v: Math.min(ceiling * frenzy(cast.level), cast.speed * scale),
    hp: hit.role === 'tank' ? 3 : 1,
    flips: flipsFor(hit.role, cast.level),
    ammo: hit.role === 'thrower' ? 3 : 0,
    cloak,
    wait: false,
    size: 1,
    hard: !cloak && tinHat(hit.role, cast),
  };
}

function flipsFor(role: Role, level: number) {
  if (role === 'pinata') return BANK_FLIPS;
  if (role !== 'dodger') return 0;
  return level >= 18 ? 2 : 1;
}

/** Phrases a bar may draw: near the cap normally, well below it for a rest. */
function candidates(tier: number, rest: boolean, vipUsed: boolean) {
  const high = rest ? Math.max(0, tier - 3) : tier;
  const low = rest ? Math.max(0, tier - 5) : Math.max(0, tier - 2);
  return PHRASES.filter(
    (entry) =>
      entry.tier >= low &&
      entry.tier <= high &&
      !(vipUsed && entry.hits.some((hit) => hit.role === 'vip')),
  );
}

function choices(
  plan: Challenge,
  bar: number,
  bonus: number,
  vipUsed: boolean,
) {
  // Only the full waves have room for an opening rush. Escorts are three bars.
  const main = plan.bars >= 5 && plan.tier >= 4;
  if (main && bar === 0) return RUSHES.filter((p) => p.tier <= plan.tier);
  const last = bar === plan.bars - 1;
  const rest = bar % 4 === 3 && !last && (!main || bonus < 0);
  const pool = candidates(plan.tier, rest, vipUsed);
  // A long phrase must not swallow the interval or spill into the boss entrance.
  if (bar + 1 === bonus || (last && main))
    return pool.filter((p) => p.beats === 4 && (!last || p.hits.length >= 4));
  return pool;
}

interface Cursor {
  time: number;
  side: Side;
  notes: Note[];
}

function writePhrase(entry: Phrase, grid: Grid, cursor: Cursor, cast: Casting) {
  const jitter = 0.92 + cast.roll() * 0.16;
  // One slow walker on beat one would postpone every runner behind it.
  const speed = RUSHES.includes(entry) ? Math.max(332, cast.speed) : cast.speed;
  const paced = { ...cast, speed: speed * jitter };
  for (const hit of entry.hits) {
    const side: Side =
      hit.lane === 0 ? cursor.side : cursor.side === 1 ? -1 : 1;
    const at = cursor.time + hit.beat * grid.beat;
    cursor.notes.push(noteFor(hit, at, side, paced));
  }
  cursor.time += entry.beats * grid.beat;
  if (cast.roll() < 0.65) cursor.side = cursor.side === 1 ? -1 : 1;
}

/** A thrower stops this far out and lobs things instead of closing in. */
export const THROW_FROM = 250;

/**
 * Sim time at which a note enters the world at SPAWN to arrive on its beat:
 * on its own approach, or later and faster once the schedule has hurried it
 * (Note.lead).
 */
export function entryTime(note: Note) {
  if (note.lead !== undefined) return note.at - note.lead;
  return note.at - leadTime(approachOf(note.kind), note.v, gapOf(note));
}

/**
 * Keep generation order for ties, including an echo and an opposite-lane
 * arrival that only differ by the roundoff of a longer run's clock.
 * Round each local key independently so the order stays transitive.
 */
export function orderChart(notes: Note[], now: number) {
  const nanos = (note: Note) => Math.round((entryTime(note) - now) * 1e9);
  notes.sort((a, b) => nanos(a) - nanos(b));
}

/** How far a note walks in: from SPAWN to where it stops. */
function gapOf(note: Note) {
  return SPAWN - (note.kind === 'thrower' ? THROW_FROM : STRIKE);
}

/**
 * The latest sim time a note can enter at SPAWN and still arrive on its
 * beat: at its full speed all the way, which a runner or flyer can be
 * hurried to instead of ambling or drifting in.
 */
export function latestEntry(note: Note) {
  return note.at - gapOf(note) / note.v;
}

/** Optional shaping of one composed wave. */
export interface WaveShape {
  /** Insert the piñata bonus halfway through. */
  bonus?: boolean;
  /** Draw no phrase above this tier, for the helpers around a boss. */
  tierCap?: number;
  bars?: number;
}

function shapedPlan(level: number, grid: Grid, shape: WaveShape): Challenge {
  const base = challengeAt(level, grid.beat);
  // Keep both bars of the bank act without trading away the closing rush.
  const bonus = shape.bonus && closingBars(level) > 0 ? BONUS.beats / 4 : 0;
  return {
    speed: base.speed,
    tier: Math.min(base.tier, shape.tierCap ?? base.tier),
    bars: shape.bars ?? base.bars + bonus,
  };
}

/**
 * Writes the chart for one wave: arrivals on the beat grid, sorted by the time
 * each has to enter the world. `start` is the sim time of the first bar;
 * `roll` draws every choice, from the stream of the wave it composes.
 */
export function composeWave(
  realm: RealmDef,
  level: number,
  roll: () => number,
  grid: Grid,
  start: number,
  shape: WaveShape = {},
): Note[] {
  const plan = shapedPlan(level, grid, shape);
  const cast: Casting = { realm, level, speed: plan.speed, roll };
  const side: Side = roll() < 0.5 ? -1 : 1;
  const cursor: Cursor = { time: 0, side, notes: [] };
  const bonusBar = shape.bonus ? Math.floor(plan.bars / 2) : -1;
  let vipUsed = false;
  let bar = 0;
  while (bar < plan.bars) {
    const entry: Phrase =
      bar === bonusBar
        ? BONUS
        : pick(choices(plan, bar, bonusBar, vipUsed), roll);
    vipUsed ||= entry.hits.some((hit) => hit.role === 'vip');
    writePhrase(entry, grid, cursor, cast);
    bar += Math.ceil(entry.beats / 4);
  }
  const packed = addPacks(cursor.notes, level, grid.beat, roll);
  packed.sort((a, b) => entryTime(a) - entryTime(b));
  // Timed from 0 and moved to `start` only once sorted: the order the twists
  // draw in must not hang on the last bits of a clock, which differ between a
  // level reached by playing on and the same level resumed.
  for (const note of packed) note.at += start;
  return packed;
}

/**
 * Slides a freshly composed chart forward by whole beats until every
 * attacker has time to walk in from SPAWN at its full speed, then hurries
 * the runners and flyers that would have to have set out already, so a
 * wave they lead starts no later than one led by a marcher. Any note may
 * be the one that needs the most room: the twists reorder them.
 */
export function scheduleChart(
  s: FuryState,
  notes: Note[],
  open = s.time + 0.25,
) {
  if (notes.length === 0) return;
  const late = open - Math.min(...notes.map(latestEntry));
  const beats = Math.max(0, Math.ceil(late / s.grid.beat));
  for (const note of notes) {
    note.at += beats * s.grid.beat;
    if (entryTime(note) < open) note.lead = note.at - open;
  }
  s.chart.push(...notes);
  orderChart(s.chart, s.time);
}
