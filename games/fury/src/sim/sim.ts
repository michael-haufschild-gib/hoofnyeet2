import { countInRetry, retryWaiting, retryNumber } from './retry';
import { revealSeconds } from './types/career';
import { raiseRampart } from './chart/rampart';
import { bossAct } from './content/bosses';
import { bossFightOver, PERCH, purge } from './combat/blast';
import { composeWave, scheduleChart } from './chart/compose';
import { openingChart } from './chart/opening';
import { callStampede } from './chart/stampede';
import { rushWave } from './chart/rush';
import { ringHeal } from './combat/contact';
import { resolveCombat } from './combat/volley';
import { castResidents } from './chart/residents';
import { seatRiders } from './chart/riders';
import { sideshow } from './chart/sideshows';
import {
  beginDemolition,
  demolitionResult,
  stepDemolition,
} from './demolition';
import { closeFuryClock, openingClock, tickFuryClock } from './clock';
import { draws } from './draws';
import { advanceFuryStop, blankFury, type FuryOptions } from './fresh';
import { awardFeats } from './gear/feats';
import { installGadget } from './gear/gadgets';
import { gradeLevel } from './gear/rank';
import { twistChart } from './gear/twist';
import { acceptsTap } from './combat/kick';
import { nextBeat } from './combat/paths';
import { advanceEntrant } from './combat/venue';
import { isSprung } from './content/venues';
import { bossTrack, lapRate, trackBeat, type TrackId } from './chart/music';
import { nextBribe, perkTray } from './gear/loot';
import { modsFor } from './gear/perks';
import { isGadget } from './types/perk-ids';
import {
  bossAt,
  overtime,
  plusOneAt,
  realmAt,
  sunStop,
  WAVES,
} from './content/realms';
import { type ActorId, isBank } from './content/roster';
import { enlist, spawnDue } from './combat/scripts';
import { perkFired, rampage } from './combat/slay';
import { BANK_FLIPS, PHASE_TIME, LESSON_STOPS, SPAWN, STEP } from './tuning';
import type { FuryState, Phase, Side } from './types/types';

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
function cueMusic(s: FuryState, track: TrackId, rate: number, from = s.time) {
  s.grid = { beat: trackBeat(track, rate), zero: from + CUE };
  s.events.push({ type: 'music', track, rate, zero: s.grid.zero });
}

function cueRealm(s: FuryState) {
  const realm = realmAt(s.route, s.stop);
  const hurry = s.muts.includes('hasty') ? 1.1 : 1;
  cueMusic(
    s,
    realm.music,
    realm.rate * lapRate(s.stop) * hurry,
    s.levelStep * STEP,
  );
}

/** A fresh run, standing in the first world before its first wave. */
export function createFury(options: FuryOptions): FuryState {
  const state = blankFury(options);
  if (beginDemolition(state)) enter(state, 'demolition');
  else {
    countInRetry(state, options.retry === 'death', options.restarted?.runTicks);
    cueRealm(state);
  }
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
export function tapFury(s: FuryState, button: FuryState['inbox'][number]) {
  if (!retryWaiting(s) && acceptsTap(s.phase)) s.inbox.push(button);
}

/** A catch tapped before the bell must not fire an AUTO at a newly arrived boss. */
function keepCatch(s: FuryState, side: Side) {
  const tap = s.pony.queued[side];
  if (!tap) return;
  if (s.enemies.some((e) => e.side === side && isBank(e.actor)))
    delete tap.weapon;
  else s.pony.queued[side] = null;
}

function enter(s: FuryState, phase: Phase) {
  if (phase === 'boss' || phase === 'wave') {
    keepCatch(s, -1);
    keepCatch(s, 1);
  }
  s.phase = phase;
  s.since = s.time;
  s.events.push({ type: 'phase', phase });
}

function startWave(s: FuryState) {
  const realm = realmAt(s.route, s.stop);
  const start = nextBeat(s.grid, s.time);
  const level = furyLevel(s);
  s.pony.helmet = s.mods.helmet && !overtime(s.route, s.stop);
  const opening = openingChart(s, start);
  if (opening) {
    const [solo, lead] = opening;
    scheduleChart(s, opening);
    // Nothing in the back row should shoot the rabbit before the first return.
    if (solo?.kind === 'thrower' && lead)
      s.crewAt = Math.max(s.crewAt ?? 0, lead.at);
  } else {
    const bonus = s.wave === 1 && s.stop % 2 === 1;
    const roll = draws(s.seed, 'fury:wave', level);
    const notes = composeWave(realm, level, roll, s.grid, start, { bonus });
    const twist = draws(s.seed, 'fury:twist', level);
    const chart = twistChart(notes, s.muts, s.grid.beat, twist);
    castResidents(s, notes, chart, start);
    sideshow(s, chart, start);
    seatRiders(s, chart);
    scheduleChart(s, chart);
  }
  s.events.push({ type: 'wave', wave: s.wave, boss: false });
  enter(s, 'wave');
}

/** Health a boss turns up with; the taxman may have been at it first. */
function bossHealth(s: FuryState) {
  const finale = sunStop(s.route, s.stop) ? 6 : 0;
  const hp = Math.min(12, 6 + s.stop) + Math.floor(s.stop / 12) * 4 + finale;
  if (s.mods.bossHp < 1) perkFired(s, 'auditor');
  return Math.max(3, Math.round(hp * s.mods.bossHp));
}

/** The first escort gives the headliners room for their opening exchange. */
export function composeEscort(s: FuryState, open?: number) {
  if (s.stop === 0) return;
  const realm = realmAt(s.route, s.stop);
  const beat = s.grid.beat;
  const crowded = plusOneAt(s.route, s.stop) ? 4 : 0;
  const rest = (Math.max(2, 8 - s.stop) + crowded) * beat;
  const helpers = s.enemies.filter((e) => e.kind !== 'boss' && !e.parade);
  const last = Math.max(0, ...helpers.map((e) => e.at));
  const start = nextBeat(s.grid, Math.max(s.time + rest, last + beat * 2));
  const tierCap = Math.min(4, Math.floor((s.stop - 1) / 2));
  const shape = { tierCap, bars: 3 };
  // An earlier wave clear must not reroll the boss's opening cast.
  const elapsed =
    s.phase === 'boss' ? Math.round((s.time - s.since) / STEP) : 0;
  const tick = s.stop < LESSON_STOPS ? s.step - s.levelStep : elapsed;
  const roll = draws(s.seed, 'fury:escort', s.stop, tick);
  const notes = composeWave(realm, furyLevel(s), roll, s.grid, start, shape);
  scheduleChart(s, notes, open);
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
  let last = boss;
  if (guest) {
    const other: Side = side === 1 ? -1 : 1;
    const far = { actor: guest.actor, side: other };
    last = summon(s, far, Math.ceil(hp * SHARED.guest), 1);
  }
  // Reserve the last volley, its counter and the first charge for the bosses.
  composeEscort(s, last.next + (last.ammo + 3.25) * s.grid.beat);
  s.events.push({ type: 'wave', wave: s.wave, boss: true });
  enter(s, 'boss');
  if (guest) raiseRampart(s);
}

function fieldClear(s: FuryState) {
  // Give the player one clean out-and-back before the boss shares the juggle.
  const finale = s.wave === WAVES - 1;
  return (
    s.chart.length === 0 &&
    s.enemies.every(
      (e) =>
        e.parade ||
        e.crossed ||
        isSprung(e.actor) ||
        (finale && isBank(e.actor) && e.flips <= BANK_FLIPS - 2),
    )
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
  if (!bossFightOver(s)) {
    if (!s.duel && s.chart.length === 0) composeEscort(s);
    return;
  }
  s.chart.length = 0;
  s.strikes.length = 0;
  delete s.freezer;
  delete s.orders;
  purge(s, 'perk');
  gradeLevel(s);
  awardFeats(s, true);
  s.events.push({ type: 'music', track: null, rate: 1, zero: s.time });
  enter(s, 'clear');
}

/**
 * Swaps the perks on offer for another draw, for coins. True when it did; at
 * the pick it raises a reroll event either way, so the show can sound it.
 */
export function rerollPerks(s: FuryState) {
  if (s.phase !== 'pick') return false;
  const bribe = nextBribe(s);
  if (!bribe || s.tally.coins < bribe.cost) {
    s.events.push({ type: 'reroll', paid: false });
    return false;
  }
  s.events.push({ type: 'reroll', paid: true });
  s.tally.coins -= bribe.cost;
  s.rerolls += 1;
  s.offer = [...bribe.fresh, ...s.offer.slice(bribe.fresh.length)];
  return true;
}

function stepClear(s: FuryState) {
  if (!phaseOver(s, PHASE_TIME.clear)) return;
  delete s.duel;
  s.rerolls = 0;
  s.offer = perkTray(s, 0);
  if (s.offer.length === 0) enter(s, 'travel');
  else enter(s, 'pick');
}

function openFight(s: FuryState) {
  cueRealm(s);
  enter(s, 'intro');
}

function stepBonus(s: FuryState) {
  const round = s.demolition;
  if (round && !stepDemolition(s, round)) {
    if (!('live' in s.watch)) return;
    const result = demolitionResult(round);
    if (result !== 'playing') closeFuryClock(s);
    if (result === 'timeout') s.events.push({ type: 'demolition-timeout' });
    return;
  }
  delete s.demolition;
  s.watch = openingClock(s.checkpoint);
  s.levelStep = s.step;
  openFight(s);
}

function stepTravel(s: FuryState) {
  if (!phaseOver(s, PHASE_TIME.travel)) return;
  advanceFuryStop(s);
  if (beginDemolition(s)) return enter(s, 'demolition');
  openFight(s);
}

function stepIntro(s: FuryState) {
  if (phaseOver(s, revealSeconds(s.stop))) startWave(s);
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
  demolition: stepBonus,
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

function advanceTime(s: FuryState) {
  // The choice already starts travel. Hold the deadline in whole ticks only while browsing.
  if (s.phase === 'pick' && rampage(s))
    s.meter.until = (Math.round(s.meter.until / STEP) + 1) * STEP;
  tickFuryClock(s);
  s.step += 1;
  s.time = s.step * STEP;
}

/**
 * Advances the run by one fixed step. Events for the step are appended to
 * `s.events`; the caller drains them. A dead run no longer advances.
 */
export function stepFury(s: FuryState) {
  if (s.phase === 'dead') return;
  advanceTime(s);
  if (retryWaiting(s)) return;
  if (s.goTick !== undefined && retryNumber(s) === null) delete s.goTick;
  if (s.phase !== 'demolition') {
    const from = s.events.length;
    spawnDue(s);
    callStampede(s);
    for (const e of s.enemies) advanceEntrant(s, e);
    resolveCombat(s);
    if (s.events.length > from) rushWave(s, from);
  }
  PHASES[s.phase](s);
  retirePresses(s);
}

function retirePresses(s: FuryState) {
  if (s.meter.solo && s.phase !== 'wave' && s.phase !== 'boss')
    delete s.meter.solo;
  if (s.phase !== 'wave' && s.pony.flurry) delete s.pony.flurry;
  if (s.footwork && (s.phase === 'clear' || !acceptsTap(s.phase)))
    delete s.footwork;
}
