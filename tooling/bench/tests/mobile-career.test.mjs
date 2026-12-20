import test from 'node:test';
import assert from 'node:assert/strict';
import { stateHash } from '../../../packages/core/src/index.ts';
import { InputChords } from '../../../packages/platform/src/index.ts';
import { furyRunInput } from '../../../games/fury/src/input.ts';
import { furySim } from '../../../games/fury/src/sim/def.ts';
import { powerCount } from '../../../games/fury/src/sim/types/footwork.ts';
import { createMobilePilot } from '../../../games/fury/scripts/players/mobile.mjs';
import { runMobileCareer } from '../../../games/fury/scripts/players/career.mjs';
import { mobileField } from '../../../games/fury/scripts/players/field.mjs';
import {
  MOBILE_COHORTS,
  mobilePerson,
  mobileStream,
} from '../../../games/fury/scripts/players/people.mjs';
import { mobileScreen } from '../../../games/fury/scripts/players/screen.mjs';
import { MobileThumbs } from '../../../games/fury/scripts/players/thumbs.mjs';

const mobile = {
  sameMs: 100,
  moveMs: 133,
  sight: 'ideal',
  seed: 11,
  cohort: 'speedrunner',
  participant: 0,
  hz: 30,
};

function privateChart(s) {
  const privateFields = new Set([
    'chart',
    'mods',
    'missiles',
    'gadgets',
    'route',
    'orders',
    'pony',
  ]);
  return new Proxy(s, {
    get(target, field, receiver) {
      if (typeof field === 'string' && privateFields.has(field))
        throw new Error('Hidden field ' + field);
      return Reflect.get(target, field, receiver);
    },
  });
}

void test('A running player can respond to a ring while the chart and collision data are inaccessible', () => {
  const s = furySim.create({ seed: 11 }, []);
  const player = createMobilePilot({ ...mobile, sight: 'rings' });
  const masked = privateChart(s);
  let seen = false,
    taps = 0;
  for (let tick = 1; tick <= 600; tick++) {
    const before = s.step;
    const actions = player.sample(masked, tick);
    const screen = mobileScreen(masked, tick, true);
    if (screen.rings?.some((due) => due !== null)) seen = true;
    assert.equal(before, s.step);
    const events = [];
    furySim.step(s, actions, events);
    player.observe(events);
    taps += actions.length;
  }
  assert.equal(seen, true);
  assert.ok(taps >= 1);
  assert.ok(player.totals().timed >= 1);
});

void test('A live SP uses two downs, a released S, and no immediate same-thumb retap', () => {
  const hands = new MobileThumbs(
    mobilePerson(mobile),
    mobileStream('physical'),
  );
  hands.advance(4);
  assert.equal(hands.press('S', 'phrase'), true);
  assert.equal(hands.press('R', 'mash'), false);
  assert.equal(hands.press('P', 'phrase'), true);
  assert.deepEqual(hands.actions, ['sDown', { held: 'S', key: 'P' }]);
  const releases = [];
  for (let tick = 5; tick <= 16; tick++) {
    hands.advance(tick);
    releases.push(...hands.actions);
    assert.equal(hands.available('L'), false);
  }
  assert.deepEqual(releases, ['sUp']);
  hands.advance(20);
  assert.equal(hands.available('L'), true);
  assert.equal(hands.press('L', 'mash'), true);
  for (let tick = 21; tick <= 28; tick++) hands.advance(tick);
  assert.equal(hands.available('L'), false);
  for (let tick = 29; tick <= 36; tick++) hands.advance(tick);
  assert.equal(hands.available('L'), true);
  const split = new MobileThumbs(
    mobilePerson(mobile),
    mobileStream('physical'),
  );
  split.advance(4);
  assert.equal(split.press('S', 'phrase'), true);
  split.advance(8);
  assert.equal(split.press('P', 'phrase'), true);
  // One full 30 Hz frame exceeds the 33 ms pairing window.
  assert.deepEqual(split.actions, ['P']);
});

void test('A movement limit applies to switching pads and a rest reduces accumulated effort', () => {
  const person = mobilePerson({ ...mobile, sameMs: 133, moveMs: 200 });
  const hands = new MobileThumbs(person, mobileStream('spacing'));
  for (let tick = 0; tick <= 3600; tick += 4) {
    hands.advance(tick);
    if (tick % 24 === 0) {
      assert.equal(hands.press('L', 'mash'), true);
      assert.equal(hands.press('R', 'mash'), true);
    }
  }
  const hot = hands.load();
  for (let tick = 3601; tick <= 3616; tick++) hands.advance(tick);
  assert.equal(hands.available('P'), false);
  assert.equal(hands.available('L'), true);
  hands.advance(3624);
  assert.equal(hands.available('P'), true);
  hands.advance(3960);
  const warm = hands.load();
  hands.advance(7200);
  assert.ok(hot > 0.8);
  assert.ok(warm < hot && warm > 0.5);
  assert.ok(hands.load() < 0.06);
});

function stamp(hand, edge, physical) {
  if (!edge.down) return [physical.release(hand, edge.cancel)];
  const action = edge.pad === 'S' ? 'sDown' : edge.pad;
  return [
    physical.interruption(edge.ms),
    physical.press(hand, action, edge.ms),
  ];
}

function checkHand(held, prior, edge) {
  const { tick, hand, pad, down } = edge;
  assert.equal(held.has(hand), !down);
  if (!down) return held.delete(hand);
  held.add(hand);
  const last = prior.get(hand);
  if (last) assert.ok(tick - last.tick >= (last.pad === pad ? 12 : 16));
  prior.set(hand, edge);
}

function reassemble(edges) {
  let current;
  const physical = new InputChords(
    furyRunInput(
      () => current.phase === 'demolition',
      'mobile',
      undefined,
      () => current.level >= 20,
    ).chords,
  );
  const log = new Map();
  const prior = new Map();
  const held = new Set();
  let door;
  for (const edge of edges) {
    const visit = edge.level + '/' + edge.attempt;
    if (door !== visit) physical.clear();
    door = visit;
    current = edge;
    const { tick, hand, cancel } = edge;
    checkHand(held, prior, edge);
    for (const action of stamp(hand, edge, physical)) {
      if (cancel || action === undefined) continue;
      const list = log.get(tick) ?? [];
      list.push(action);
      log.set(tick, list);
    }
  }
  assert.equal(held.size, 0);
  return log;
}

void test('Two physical thumbs reconstruct every logged input across an early loss and Again', () => {
  const edges = [],
    actions = [];
  const result = runMobileCareer({
    ...mobile,
    cohort: 'supercasual',
    rate: 2.5,
    levels: 1,
    tries: 5,
    onEdge: (e) => edges.push(e),
    onAction: (a) => actions.push(a),
  });
  const log = reassemble(edges);
  assert.equal(result.outcome, 'complete');
  assert.equal(result.firstDeath, 1);
  assert.equal(result.attempts.length, result.deaths + 1);
  assert.deepEqual(
    [...log.entries()],
    actions.map(({ tick, actions: frame }) => [tick, frame]),
  );
  let s = furySim.create({ seed: mobile.seed }, []);
  let clock = 0;
  const events = [];
  for (const row of result.attempts) {
    if (s.phase === 'dead') {
      s = furySim.create(
        { seed: s.seed, feats: s.feats, resume: s.checkpoint, retry: 'death' },
        [],
      );
      clock = row.startTick;
    }
    assert.equal(stateHash(s.checkpoint), row.door);
    while (clock < row.endTick) {
      events.length = 0;
      furySim.step(s, log.get(++clock) ?? [], events);
    }
    assert.equal(s.phase, row.exit);
  }
  assert.equal(stateHash(s), result.final.hash);
  assert.equal(
    result.clock.tick,
    Object.values(result.clock.phases).reduce((a, b) => a + b, 0) +
      result.clock.menuDelay,
  );
});

void test('Every mobile cohort enters the actual first wave and a retry limit reports a censored loss', () => {
  const runs = MOBILE_COHORTS.map((cohort) =>
    runMobileCareer({
      ...mobile,
      cohort,
      levels: 1,
      tries: 1,
      rate: cohort === 'supercasual' ? 2.5 : undefined,
    }),
  );
  const field = mobileField(runs);
  assert.equal(runs.length, 4);
  assert.equal(runs[0]?.outcome, 'attempt limit');
  assert.equal(runs[0]?.through, 0);
  for (const run of runs) {
    const report = field[run.person.cohort];
    assert.equal(report.bins.levels[1].entries, 1);
    assert.equal(report.planned, 0);
    assert.ok(report.actions > 0);
    assert.equal(report.actions, run.controls.ups);
  }
});

void test('An earned career cannot plan a locked move and real per-press errors break the first score', () => {
  let door;
  const planned = [];
  let presses = 0;
  const plan = ({ stop, index }) => {
    assert.ok(stop >= 19);
    assert.ok(index < powerCount(mobile.seed, stop));
    planned.push(index);
  };
  const earned = runMobileCareer({
    ...mobile,
    levels: 20,
    tries: 8,
    unlocked: () => 50,
    slip: 0,
    onEntry: ({ checkpoint }) => {
      if (checkpoint.stop === 19) door ??= checkpoint;
    },
    onEdge: (e) => {
      if (e.down && e.pad === 'P') {
        assert.ok(e.level >= 20);
        presses++;
      }
    },
    onPlan: plan,
  });
  assert.equal(earned.through, 20);
  assert.deepEqual([...new Set(planned)], [0]);
  assert.ok(earned.totals.correct > 0);
  assert.ok(presses > 0);
  assert.equal(door?.stop, 19);
  const bad = runMobileCareer({
    ...mobile,
    levels: 20,
    tries: 1,
    resume: door,
    slip: 0,
    pressError: 1,
  });
  assert.equal(bad.totals.slips, 0);
  assert.equal(bad.totals.errant, bad.controls.contexts.phrase);
  assert.ok(bad.totals.errant >= 4);
  assert.equal(bad.totals.correct, 0);
  assert.equal(bad.attempts[0].door, stateHash(door));
  const slips = runMobileCareer({
    ...mobile,
    levels: 20,
    tries: 1,
    resume: door,
    slip: 1,
    pressError: 0,
  });
  assert.equal(slips.totals.errant, 0);
  assert.equal(slips.totals.slips, slips.totals.plans);
  assert.ok(slips.totals.slips >= 1);
  assert.equal(slips.attempts[0].door, stateHash(door));
});

void test('The mobile pilot rejects unknown cohorts, invalid clocks and sub-100 ms bursts', () => {
  assert.throws(() => createMobilePilot({ ...mobile, hz: 37 }), /Hz/);
  assert.throws(
    () => createMobilePilot({ ...mobile, cohort: 'expert' }),
    /cohort/,
  );
  assert.throws(() => createMobilePilot({ ...mobile, sameMs: 90 }), /spacing/);
  assert.throws(() => createMobilePilot({ ...mobile, slip: 1.01 }), /slip/);
  assert.throws(
    () => createMobilePilot({ ...mobile, pressError: -1 }),
    /pressError/,
  );
});
