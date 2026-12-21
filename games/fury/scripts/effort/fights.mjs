import { stateHash } from '../../../../packages/core/src/index.ts';
import { furySim } from '../../src/sim/def.ts';
import { specialCharge, specialReady } from '../../src/sim/combat/charge.ts';
import { commandRestTicks, powerCount } from '../../src/sim/types/footwork.ts';
import { runMobileCareer } from '../players/career.mjs';
import { effortPilot } from './hands.mjs';
import { EffortMeasure } from './measure.mjs';

/** Collect the first arrival on real careers, including shops, demolition, old cooldowns and previous receipts. */
export function effortDoors({ seed, participant, shop }, from, to) {
  const doors = [];
  const path = runMobileCareer({
    seed,
    participant,
    pickStyle: shop,
    cohort: 'speedrunner',
    hz: 60,
    paced: true,
    pinch: true,
    fromMemory: true,
    levels: to,
    tries: 12,
    onEntry({ level, attempt, checkpoint, feats }) {
      if (attempt === 1 && level >= from)
        doors.push({ seed, resume: checkpoint, feats });
    },
  });
  if (path.through !== to || doors.length !== to - from + 1)
    throw new Error(
      'Incomplete carrier at level ' + path.reached + ' on ' + seed,
    );
  return { doors, carrierDeaths: path.deaths };
}

function counters() {
  return {
    hurt: 0,
    lost: 0,
    clang: 0,
    launches: 0,
    paid: 0,
    switch: 0,
    hits: 0,
    gold: 0,
    ready: 0,
    empty: 0,
    handsOffCovered: 0,
    joined: 0,
    wave: 0,
  };
}

// Observe the bank just before a pending POWER goes live. These labels never go to the hands.
function bank(s) {
  const solo = s.meter.solo;
  if (solo?.kind !== 'command' || solo.untilTick !== s.step + 1) return null;
  if (specialReady(s)) return 'ready';
  return specialCharge(s) === 0 ? 'empty' : 'charging';
}

function launch(r, e, status, step) {
  if (!e.footwork) {
    r.count.gold++;
    return;
  }
  if (status === null) throw new Error('Command without a finishing press');
  const { code } = e.footwork;
  const last = r.fired.get(code);
  if (last && step - last.step < r.rest)
    throw new Error('Duplicate launch before cooldown');
  r.fired.set(code, { step, paid: false });
  r.count.launches++;
  if (status !== 'charging') r.count[status]++;
}

function paid(r, code) {
  const act = r.fired.get(code);
  if (!act || act.paid) throw new Error('Duplicate or unlaunched receipt');
  act.paid = true;
  r.count.paid++;
  r.distinct.add(code);
}

function observe(r, e, status, hearts, step) {
  r.pilot.notice(e);
  const c = r.count;
  if (e.type === 'hurt') {
    c.hurt++;
    c.lost += Math.max(1, hearts - e.hearts);
  }
  if (e.type === 'clang') c.clang++;
  if (e.type === 'special' && e.stage === 'fire') launch(r, e, status, step);
  if (e.type === 'switchTricks') c.switch++;
  if (e.type === 'hit' && e.footwork) c.hits++;
  if (e.type === 'footwork') paid(r, e.code);
}

function protectedByPower(s) {
  const { special, guard, protectedUntil } = s.meter;
  return special?.footwork || guard?.footwork || s.step < protectedUntil;
}

function hands(r, s, tick) {
  const active = s.phase === 'wave' || s.phase === 'boss';
  r.measure.begin(active, tick);
  const actions = r.pilot.sample(s, tick);
  for (const a of actions)
    if (typeof a === 'object' && a.held) r.count.joined++;
  if (active && r.pilot.free() && protectedByPower(s))
    r.count.handsOffCovered++;
  return actions;
}

function step(r, s, tick) {
  const hearts = s.pony.hearts;
  const actions = hands(r, s, tick);
  const status = bank(s);
  // Only rushWave moves an existing suffix earlier. Measure its tail,
  // independently of whether earlier walk-ons translate into a faster finish.
  const last = s.phase === 'wave' ? s.chart.at(-1) : null;
  const before = last?.at;
  if (s.phase === 'wave') r.count.wave++;
  r.events.length = 0;
  furySim.step(s, actions, r.events);
  if (last && last.at < before) r.pulled += before - last.at;
  for (const e of r.events) observe(r, e, status, hearts, tick);
}

function finished(s) {
  return s.phase === 'clear' || s.phase === 'dead';
}

function fight(options, style, participant, attempt) {
  const s = furySim.create(structuredClone(options), []);
  const known = powerCount(s.seed, s.stop);
  const level = s.stop + 1;
  if (s.phase !== 'intro' || s.checkpoint.tries !== attempt - 1)
    throw new Error('Not the expected earned entry');
  const measure = new EffortMeasure(style);
  const pilot = effortPilot(
    style,
    { participant, level, known, attempt },
    measure.edge,
  );
  const r = {
    events: [],
    pilot,
    measure,
    count: counters(),
    distinct: new Set(),
    fired: new Map(),
    rest: commandRestTicks(s.stop),
    pulled: 0,
  };
  const before = s.tally.lastSpecial?.uses ?? 0;
  let roster = null;
  while (!finished(s) && s.step < 120 * furySim.hz) {
    if (roster === null && s.phase === 'wave')
      roster = stateHash([s.enemies, s.chart]);
    step(r, s, s.step + 1);
  }
  const exit = finished(s) ? s.phase : 'timeout';
  return {
    row: {
      attempt,
      exit,
      roster,
      steps: s.step,
      ...measure.finish(s.step),
      ...r.count,
      distinct: r.distinct.size,
      ...pilot.totals(),
      spent: (s.tally.lastSpecial?.uses ?? 0) - before,
      pulledMs: Math.round(r.pulled * 1000),
    },
    again: {
      seed: s.seed,
      resume: s.checkpoint,
      feats: s.feats,
      retry: 'death',
    },
  };
}

/** Retry only genuine deaths, starting each comparison from the same unmodified first door. */
export function effortVisits(entry, style, participant, tries) {
  const rows = [];
  let options = entry;
  for (let attempt = 1; attempt <= tries; attempt++) {
    const { row, again } = fight(options, style, participant, attempt);
    rows.push(row);
    if (row.exit !== 'dead') break;
    options = again;
  }
  return rows;
}
