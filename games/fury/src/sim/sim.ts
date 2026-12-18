import { bossAct } from './content/bosses';
import { dmath } from '../../../../packages/core/src/index';
import { PERCH, purge } from './combat/blast';
import {
  composeTutorial,
  composeWave,
  entryTime,
  latestEntry,
  orderChart,
  THROW_FROM,
} from './chart/compose';
import { ringHeal, stepContacts } from './combat/contact';
import {
  primeDetonation,
  launchDetonation,
  stepDetonation,
} from './combat/detonation';
import { castResidents } from './chart/residents';
import { sideshow } from './chart/sideshows';
import { draws } from './draws';
import { blankFury, checkpointOf, sturdiness, type FuryOptions } from './fresh';
import { awardFeats } from './gear/feats';
import { installGadget, stepGadgets } from './gear/gadgets';
import { mutatorsAt } from './gear/mutators';
import { gradeLevel } from './gear/rank';
import { twistChart } from './gear/twist';
import { releaseWaitingTaps, resolveTap } from './combat/kick';
import { stepMissiles } from './combat/missiles';
import { approachOf, nextBeat } from './combat/paths';
import { advanceEntrant, stepWind } from './combat/venue';
import { isSprung } from './content/venues';
import { bossTrack, lapRate, trackBeat, type TrackId } from './chart/music';
import { modsFor, perkOffer } from './gear/perks';
import { isGadget } from './types/perk-ids';
import {
  bossAt,
  overtime,
  plusOneAt,
  realmAt,
  sunStop,
  WAVES,
} from './content/realms';
import type { ActorId } from './content/roster';
import { enlist, stepScripts } from './combat/scripts';
import { rampage, perkFired, startRampage } from './combat/slay';
import { expireSpecial, fireSpecial, stepSpecial } from './combat/special';
import { pickSuper, stepSuper } from './combat/supers';
import { SPAWN, STEP, STRIKE } from './tuning';
import type { FuryState, Note, Phase, Side } from './types/types';

/** Seconds each scripted phase lasts. */
const PHASE_TIME = { intro: 1.2, lull: 0.4, clear: 2.2, travel: 1.8 };

/**
 * Whether the current phase has lasted `seconds`, counted in whole steps: a
 * level reached by playing on and the same level resumed from its checkpoint
 * keep different clocks, whose rounding must not make one phase a step longer.
 */
function phaseOver(s: FuryState, seconds: number) {
  return Math.round((s.time - s.since) / STEP) >= Math.round(seconds / STEP);
}

/** Seconds between asking for a track and its first beat. */
const CUE = 0.3;

/** Starts a track and moves the beat grid onto it. */
function cueMusic(s: FuryState, track: TrackId, rate: number) {
  s.grid = { beat: trackBeat(track, rate), zero: s.time + CUE };
  s.events.push({ type: 'music', track, rate, zero: s.grid.zero });
}

function cueRealm(s: FuryState) {
  const realm = realmAt(s.route, s.stop);
  const hurry = s.muts.includes('hasty') ? 1.1 : 1;
  cueMusic(s, realm.music, realm.rate * lapRate(s.stop) * hurry);
}

/** A fresh run, standing in the first world before its first wave. */
export function createFury(options: FuryOptions): FuryState {
  const state = blankFury(options);
  cueRealm(state);
  return state;
}

/**
 * The number that sets difficulty. It only ever rises during a run: gently
 * over the first three levels, then by four a level.
 */
export function furyLevel(s: FuryState) {
  return s.stop * 2 + Math.max(0, s.stop - 2) * 2 + s.wave;
}

/** Hands a tap to the simulation, which judges it on its next step. */
export function tapFury(s: FuryState, button: Side | 'S') {
  if (s.phase === 'dead' || s.phase === 'pick' || s.phase === 'travel') return;
  s.inbox.push(button);
}

function enter(s: FuryState, phase: Phase) {
  s.phase = phase;
  s.since = s.time;
  s.events.push({ type: 'phase', phase });
}

/**
 * Slides a freshly composed chart forward by whole beats until every
 * attacker has time to walk in from SPAWN at its full speed, then hurries
 * the runners and flyers that would have to have set out already, so a
 * wave they lead starts no later than one led by a marcher. Any note may
 * be the one that needs the most room: the twists reorder them.
 */
function schedule(s: FuryState, notes: Note[], open = s.time + 0.25) {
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

function startWave(s: FuryState) {
  const realm = realmAt(s.route, s.stop);
  const start = nextBeat(s.grid, s.time);
  const level = furyLevel(s);
  s.pony.helmet = s.mods.helmet && !overtime(s.route, s.stop);
  if (s.tutorial && level === 0) {
    schedule(s, composeTutorial(realm, s.grid, start));
  } else {
    const bonus = s.wave === 1 && s.stop % 2 === 1;
    const roll = draws(s.seed, 'fury:wave', level);
    const notes = composeWave(realm, level, roll, s.grid, start, { bonus });
    const twist = draws(s.seed, 'fury:twist', level);
    const chart = twistChart(notes, s.muts, s.grid.beat, twist);
    castResidents(s, notes, chart, start);
    sideshow(s, chart, start);
    schedule(s, chart);
  }
  s.events.push({ type: 'wave', wave: s.wave, boss: false });
  enter(s, 'wave');
  if (s.wave > 0 || s.mods.crash <= 0) return;
  startRampage(s, s.mods.crash);
  perkFired(s, 'vows');
}

/** Health a boss turns up with; the taxman may have been at it first. */
function bossHealth(s: FuryState) {
  const finale = sunStop(s.route, s.stop) ? 6 : 0;
  const hp = Math.min(12, 6 + s.stop) + Math.floor(s.stop / 12) * 4 + finale;
  if (s.mods.bossHp < 1) perkFired(s, 'auditor');
  return Math.max(3, Math.round(hp * s.mods.bossHp));
}

/** `open` keeps a solo headliner's entrance clear through its first telegraph. */
export function composeEscort(s: FuryState, open?: number) {
  if (s.stop === 0) return;
  const realm = realmAt(s.route, s.stop);
  const beat = s.grid.beat;
  const crowded = plusOneAt(s.route, s.stop) ? 4 : 0;
  const rest = (Math.max(2, 8 - s.stop) + crowded) * beat;
  const helpers = s.enemies.filter((e) => e.kind !== 'boss');
  const last = Math.max(0, ...helpers.map((e) => e.at));
  const start = nextBeat(s.grid, Math.max(s.time + rest, last + beat * 2));
  const tierCap = Math.min(4, Math.floor((s.stop - 1) / 2));
  const shape = { tierCap, bars: 3 };
  const roll = draws(s.seed, 'fury:escort', s.stop, s.step - s.levelStep);
  const notes = composeWave(realm, furyLevel(s), roll, s.grid, start, shape);
  schedule(s, notes, open);
}

/** Share of a boss's health each of two bosses turns up with. */
const SHARED = { host: 0.55, guest: 0.45 };

/** A loaded boss drops onto its perch. Stagger the guest's opening shot. */
function summon(
  s: FuryState,
  cast: { actor: ActorId; side: Side },
  hp: number,
  delay: number,
) {
  const side = cast.side;
  const boss = enlist(s, {
    at: 0,
    side,
    kind: 'boss',
    actor: cast.actor,
    v: 0,
    hp,
    flips: 0,
    ammo: bossAct(cast.actor).second ? 2 : 1,
    cloak: false,
    wait: false,
    size: 1,
    path: { type: 'hold', d: SPAWN },
    next: 0,
    owner: 0,
    crossed: false,
    count: 0,
  });
  boss.path = {
    type: 'arc',
    at: s.time,
    from: side * SPAWN,
    to: side * PERCH,
    span: s.grid.beat * 3,
    apex: 200,
  };
  boss.next = s.time + boss.path.span + 0.16 + delay * s.grid.beat;
  return boss;
}

/** The boss arrives, and from the ninth level so does the one before it. */
function startBoss(s: FuryState) {
  const side: Side = draws(s.seed, 'fury:boss-side', s.stop)() < 0.5 ? -1 : 1;
  const hp = bossHealth(s);
  const host = bossAt(s.route, s.stop).actor;
  const guest = plusOneAt(s.route, s.stop);
  const lead = guest ? Math.ceil(hp * SHARED.host) : hp;
  const boss = summon(s, { actor: host, side }, lead, 0);
  if (guest) {
    const other: Side = side === 1 ? -1 : 1;
    const far = { actor: guest.actor, side: other };
    summon(s, far, Math.ceil(hp * SHARED.guest), 1);
  }
  composeEscort(s, guest ? undefined : boss.next);
  s.events.push({ type: 'wave', wave: s.wave, boss: true });
  enter(s, 'boss');
}

function spawnDue(s: FuryState) {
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

function fieldClear(s: FuryState) {
  return (
    s.chart.length === 0 &&
    s.enemies.every((e) => e.crossed || isSprung(e.actor))
  );
}

function stepWave(s: FuryState) {
  if (s.meter.detonationTick !== undefined || !fieldClear(s)) return;
  if (s.wind) delete s.wind;
  s.wave += 1;
  ringHeal(s);
  enter(s, 'lull');
  if (s.wave >= WAVES) cueMusic(s, bossTrack(s.stop), lapRate(s.stop));
}

function stepLull(s: FuryState) {
  if (!phaseOver(s, PHASE_TIME.lull)) return;
  if (s.wave < WAVES) startWave(s);
  else startBoss(s);
}

function stepBossPhase(s: FuryState) {
  const alive = s.enemies.some((e) => e.kind === 'boss');
  if (alive) {
    if (s.chart.length === 0) composeEscort(s);
    return;
  }
  s.chart.length = 0;
  s.strikes.length = 0;
  purge(s, 'perk');
  gradeLevel(s);
  awardFeats(s, true);
  s.events.push({ type: 'music', track: null, rate: 1, zero: s.time });
  enter(s, 'clear');
}

function offerRoll(s: FuryState) {
  return draws(s.seed, 'fury:offer', s.stop, s.rerolls);
}

/** Coins the next reroll of the perks on offer costs. */
export function rerollCost(s: FuryState) {
  return 10 * dmath.ipow(2, s.rerolls);
}

/**
 * Swaps the perks on offer for another draw, for coins. True when it did; at
 * the pick it raises a reroll event either way, so the show can sound it.
 */
export function rerollPerks(s: FuryState) {
  if (s.phase !== 'pick') return false;
  const cost = rerollCost(s);
  const paid = s.tally.coins >= cost;
  s.events.push({ type: 'reroll', paid });
  if (!paid) return false;
  s.tally.coins -= cost;
  s.rerolls += 1;
  s.offer = perkOffer(s.perks, offerRoll(s), s.mods.choices);
  return true;
}

function stepClear(s: FuryState) {
  if (!phaseOver(s, PHASE_TIME.clear)) return;
  s.rerolls = 0;
  s.offer = perkOffer(s.perks, offerRoll(s), s.mods.choices);
  if (s.offer.length === 0) enter(s, 'travel');
  else enter(s, 'pick');
}

function stepTravel(s: FuryState) {
  if (!phaseOver(s, PHASE_TIME.travel)) return;
  s.stop += 1;
  s.wave = 0;
  s.news = [];
  s.pony.blackholeUsed = false;
  s.pony.defib = s.mods.defib && !overtime(s.route, s.stop);
  s.pony.maxHearts = sturdiness(s.perks, overtime(s.route, s.stop));
  s.pony.hearts = s.pony.maxHearts;
  s.meter.used = 0;
  s.muts = mutatorsAt(s.seed, s.stop);
  if (!s.meter.armed) {
    s.meter.weapon = pickSuper(s.stop, 0);
    s.meter.meter = Math.max(s.meter.meter, s.mods.headStart);
  }
  s.checkpoint = checkpointOf(s);
  s.levelStep = s.step;
  cueRealm(s);
  enter(s, 'intro');
}

function stepIntro(s: FuryState) {
  if (phaseOver(s, PHASE_TIME.intro)) startWave(s);
}

const idle = () => {};

const PHASES: Record<Phase, (s: FuryState) => void> = {
  intro: stepIntro,
  wave: stepWave,
  lull: stepLull,
  boss: stepBossPhase,
  clear: stepClear,
  pick: idle,
  travel: stepTravel,
  dead: idle,
};

/** Takes the offered perk at `index` and sends the pony to the next world. */
export function choosePerk(s: FuryState, index: number) {
  if (s.phase !== 'pick') return;
  const perk = s.offer[index];
  if (!perk) return;
  s.perks.push(perk);
  s.mods = modsFor(s.perks);
  s.offer = [];
  const pony = s.pony;
  if (perk === 'udder') {
    pony.maxHearts += 1;
    pony.hearts += 1;
  }
  if (perk === 'defib') pony.defib = true;
  if (isGadget(perk)) installGadget(s, perk);
  s.events.push({ type: 'perk', perk });
  enter(s, 'travel');
}

function drainInbox(s: FuryState) {
  const primed = primeDetonation(s);
  releaseWaitingTaps(s);
  if (s.inbox.length === 0) return;
  const hits = s.tally.hits;
  for (const button of s.inbox) {
    if (button === 'S') fireSpecial(s);
    else resolveTap(s, button);
  }
  s.inbox.length = 0;
  if (primed && s.tally.hits > hits) launchDetonation(s);
}

function settleRampage(s: FuryState) {
  if (s.meter.until === 0 || rampage(s)) return;
  s.meter.until = 0;
  s.events.push({ type: 'rampage', on: false });
}

/**
 * Advances the run by one fixed step. Events for the step are appended to
 * `s.events`; the caller drains them. A dead run no longer advances.
 */
export function stepFury(s: FuryState) {
  if (s.phase === 'dead') return;
  s.step += 1;
  s.time = s.step * STEP;
  spawnDue(s);
  for (const e of s.enemies) advanceEntrant(s, e);
  expireSpecial(s);
  drainInbox(s);
  stepSpecial(s);
  stepSuper(s);
  stepMissiles(s);
  stepGadgets(s);
  stepScripts(s);
  stepDetonation(s);
  stepContacts(s);
  if (s.wind) stepWind(s);
  settleRampage(s);
  PHASES[s.phase](s);
  if (s.phase !== 'wave' && s.pony.flurry) delete s.pony.flurry;
}
