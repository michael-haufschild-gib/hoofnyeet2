import { beginBout } from './content/fights';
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
  type BossRole,
  bossArmour,
  bossAt,
  overtime,
  plusOneAt,
  realmAt,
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

/** A headliner drops onto its perch. The clock can steal the opening exchange. */
function summon(
  s: FuryState,
  cast: { actor: ActorId; side: Side },
  role: BossRole,
) {
  const side = cast.side;
  const bout = beginBout(s, cast.actor, role);
  const boss = enlist(s, {
    at: 0,
    side,
    kind: 'boss',
    actor: cast.actor,
    v: 0,
    hp: bossArmour(s.route, s.stop, s.mods.bossHp, role),
    flips: 0,
    ammo: bout ? 0 : bossAct(cast.actor).second ? 2 : 1,
    ...(bout ? { bout } : {}),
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
  const delay = role === 'guest' ? s.grid.beat : 0;
  boss.next = s.time + boss.path.span + 0.16 + delay;
  return boss;
}

/** The boss arrives, and from the ninth level so does the one before it. */
function startBoss(s: FuryState) {
  const side: Side = draws(s.seed, 'fury:boss-side', s.stop)() < 0.5 ? -1 : 1;
  if (s.mods.bossHp < 1) perkFired(s, 'auditor');
  const host = bossAt(s.route, s.stop).actor;
  const guest = plusOneAt(s.route, s.stop);
  const boss = summon(s, { actor: host, side }, guest ? 'host' : 'solo');
  let last = boss;
  if (guest) {
    const other: Side = side === 1 ? -1 : 1;
    const far = { actor: guest.actor, side: other };
    last = summon(s, far, 'guest');
  }
  // Changing the first move must never bring the paid escorts forward.
  const bars = bossAct(last.actor).second ? 5.25 : 4.25;
  composeEscort(s, last.next + bars * s.grid.beat);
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
  // The workshop restores its own elapsed time when the bonus ends.
  if (s.meter.opening === 'remaining' && s.phase !== 'demolition')
    s.meter.until = (s.step + 1 + (s.checkpoint.rampage?.ticks ?? 0)) * STEP;
  else if (s.phase === 'pick' && rampage(s))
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
