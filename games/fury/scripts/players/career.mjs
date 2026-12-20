import { stateHash } from '../../../../packages/core/src/index.ts';
import { furySim } from '../../src/sim/def.ts';
import { mobileStream, MOBILE_HZ } from './people.mjs';
import { createMobilePilot } from './mobile.mjs';
import { mobileMarket } from './market.mjs';
import {
  mobileCounts,
  measureMobileStep,
  measureMobileAfter,
  mobileReceipt,
  closeMobileVisit,
} from './counters.mjs';

function createCareer(options) {
  const { seed, participant, cohort } = options;
  const receipt = mobileReceipt(options.onEdge);
  const pilot = createMobilePilot({ ...options, onEdge: receipt.record });
  const shop = mobileMarket(pilot.person, options.pickStyle);
  const s = furySim.create(
    { seed, resume: options.resume, feats: options.feats },
    [],
  );
  const clock = {
    tick: 0,
    combat: 0,
    eligible: 0,
    phases: {},
    menuTaps: 1,
    menuDelay: 0,
    payments: [],
  };
  return {
    options,
    pilot,
    shop,
    receipt,
    s,
    clock,
    events: [],
    attempts: [],
    store: [],
    roll: mobileStream('menu', cohort, participant, seed),
    streak: 0,
    longest: 0,
    through: s.stop,
    firstDeath: null,
    deaths: 0,
  };
}

function pause(c, taps, seconds) {
  const ticks = c.pilot.person.snap(seconds * MOBILE_HZ);
  c.clock.tick += ticks;
  c.clock.menuDelay += ticks;
  c.clock.menuTaps += taps;
}

function openDoor(c, before) {
  const { s, pilot } = c;
  pilot.reset(s);
  // Opening Moves to check the selected page adds a visit and a return.
  if (pilot.totals().lookups > before.lookups)
    pause(c, pilot.lookupTaps, 1.4 + c.roll() * 2.3);
}

function startVisit(c) {
  const { s, pilot, clock } = c;
  const before = pilot.totals();
  const pending = s.phase === 'demolition';
  if (!pending) openDoor(c, before);
  const row = {
    level: s.stop + 1,
    attempt: s.checkpoint.tries + 1,
    startTick: clock.tick,
    door: stateHash(s.checkpoint),
    owned: s.perks.length,
    hearts: s.pony.hearts,
    damage: [],
    acts: [],
    area: 'intro',
    wave: mobileCounts(),
    boss: mobileCounts(),
    before,
    hits: s.tally.hits,
    perfects: s.tally.perfects,
    uses: s.tally.lastSpecial?.uses ?? 0,
    idle: 0,
    gaps: [],
  };
  c.attempts.push(row);
  c.options.onEntry?.({
    level: row.level,
    attempt: row.attempt,
    tick: clock.tick,
    checkpoint: structuredClone(s.checkpoint),
    feats: [...s.feats],
  });
  // A cold trace starts at the unpaid prop. Moves first opens after the trophy.
  if (pending) {
    intermission(c);
    openDoor(c, before);
  }
  return row;
}

function step(c, row, menu) {
  const { s, pilot, clock, receipt, events } = c;
  const phase = s.phase;
  clock.phases[phase] = (clock.phases[phase] ?? 0) + 1;
  receipt.start(row, s);
  const actions = pilot.sample(s, ++clock.tick);
  if (menu !== undefined) actions.push(menu);
  if (actions.length)
    c.options.onAction?.({
      tick: clock.tick,
      step: s.step + 1,
      level: s.stop + 1,
      phase,
      actions: [...actions],
    });
  if (row) measureMobileStep(row, s, actions, receipt.held());
  events.length = 0;
  furySim.step(s, actions, events);
  pilot.observe(events);
  if (row) measureMobileAfter(row, s, events, clock);
}

function result(c, row) {
  const { s, pilot } = c;
  pilot.release(s.phase === 'clear' && row.level < c.options.levels);
  closeMobileVisit(row, c.clock, pilot.totals());
  row.exit = s.phase;
  row.score = s.tally.score;
  if (s.phase === 'dead') {
    c.deaths++;
    c.firstDeath ??= row.level;
    row.cause = c.events.find((e) => e.type === 'dead')?.actor;
    c.streak = 0;
    return row.attempt >= c.options.tries ? 'attempt limit' : null;
  }
  if (s.phase !== 'clear') return 'step limit';
  c.through = row.level;
  if (row.attempt === 1) c.streak++;
  c.longest = Math.max(c.longest, c.streak);
  return c.through >= c.options.levels ? 'complete' : null;
}

function retry(c) {
  const { s } = c;
  pause(c, 1, 1.4 + c.roll() * 2.6);
  c.s = furySim.create(
    { seed: s.seed, feats: s.feats, resume: s.checkpoint, retry: 'death' },
    [],
  );
}

function choose(c) {
  const { s } = c;
  const action = c.shop.next(s);
  const cash = s.tally.coins;
  const offer = [...s.offer];
  const level = s.stop + 1;
  c.clock.menuTaps++;
  step(c, null, action);
  if (action === 'X' && s.tally.coins >= cash) throw new Error('Wasted reroll');
  if (action !== 'X' && s.phase !== 'travel') throw new Error('Rejected prize');
  c.store.push({
    level,
    offer,
    picked: action === 'X' ? 'reroll' : offer[action.pick],
    price: cash - s.tally.coins,
  });
}

function intermission(c) {
  const start = c.clock.tick;
  let buyAt = null;
  while (c.s.phase !== 'intro') {
    if (c.clock.tick - start > 120 * MOBILE_HZ)
      throw new Error('No new intro after clear');
    if (c.s.phase === 'pick') {
      buyAt ??= c.clock.tick + c.shop.pause(c.s);
      if (c.clock.tick >= buyAt) {
        choose(c);
        buyAt = null;
        continue;
      }
    }
    step(c, null);
  }
}

function careerSummary(c, outcome) {
  const { pilot, s, clock, shop } = c;
  const { snap: _snap, ...person } = pilot.person;
  return {
    rules: furySim.rules,
    seed: s.seed,
    person,
    shop: shop.style,
    favourites: shop.favourites,
    target: c.options.levels,
    limit: c.options.tries,
    outcome,
    through: c.through,
    reached: s.stop + 1,
    firstDeath: c.firstDeath,
    longestClean: c.longest,
    deaths: c.deaths,
    elapsedSeconds: clock.tick / MOBILE_HZ,
    controls: c.receipt.summary(),
    totals: pilot.totals(),
    clock,
    store: c.store,
    attempts: c.attempts,
    final: {
      hash: stateHash(s),
      score: s.tally.score,
      cash: s.tally.coins,
      perks: [...s.perks],
    },
  };
}

function validateTour(o) {
  if (!Number.isInteger(o.seed) || o.seed < 0 || o.seed > 0xffffffff)
    throw new Error('Invalid course seed');
  if (o.resume && o.resume.seed !== o.seed)
    throw new Error('Resume belongs to a different seed');
  if (!Number.isInteger(o.levels) || o.levels <= (o.resume?.stop ?? 0))
    throw new Error('Choose a target after the checkpoint');
  if (!Number.isInteger(o.tries) || o.tries <= 0)
    throw new Error('Invalid attempt limit');
}

/** Play every simulation step. Goal and retry limits censor observations, never clear a level. */
export function runMobileCareer(options) {
  const c = createCareer({
    levels: 200,
    tries: 30,
    participant: 0,
    hz: 60,
    ...options,
  });
  validateTour(c.options);
  for (;;) {
    const row = startVisit(c);
    while (
      c.s.phase !== 'clear' &&
      c.s.phase !== 'dead' &&
      c.clock.tick - row.startTick < 240 * MOBILE_HZ
    )
      step(c, row);
    const end = result(c, row);
    if (end) return careerSummary(c, end);
    if (c.s.phase === 'dead') retry(c);
    else intermission(c);
  }
}
