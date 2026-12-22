import assert from 'node:assert/strict';
import test from 'node:test';
import { stateHash } from '../../../../packages/core/src/index';
import { InputChords } from '../../../../packages/platform/src/index';
import { FURY_CHORDS } from '../../src/input';
import { defaultFurySave } from '../../src/save/save';
import { furySim, type FuryAction } from '../../src/sim/def';
import {
  DEMOLITION_GO,
  demolitionDamage,
  exposedSide,
} from '../../src/sim/demolition';
import { CHORD_TICKS, FOOTWORK } from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import { powerCount } from '../../src/sim/types/footwork';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import {
  createFurySpectator,
  spectatorChoice,
} from '../../src/ui/start/spectator';
import { optionsFor, planRun } from '../../src/ui/selection';

function free(level: number) {
  const save = defaultFurySave();
  return optionsFor(planRun({ freeLevel: level }, save, 11), save);
}

function visit(level: number) {
  const options = free(level);
  const state = furySim.create(options, []);
  const choose = createFurySpectator();
  const tape = new Map<number, FuryAction[]>();
  const out: FuryAction[] = [];
  const events: FuryEvent[] = [];
  let tray = 0;
  const earned = powerCount(state.seed, state.stop);
  for (let step = 0; step < 240 / STEP && state.stop < level; step++) {
    out.length = 0;
    choose(state, out);
    if (state.phase === 'pick') {
      if (out.length === 0) tray++;
      else assert.deepEqual(out, [{ pick: spectatorChoice(state.offer) }]);
    }
    if (out.length) tape.set(state.step, out.slice());
    furySim.step(state, out, events);
    if (state.phase === 'dead') assert.fail('died at ' + state.step);
  }
  assert.equal(state.stop, level);
  assert.equal(state.tally.deaths, 0);
  assert.equal(state.tally.hurts, 0);
  const pairs = checkHands(tape, earned > 0);
  return { state, tape, events, earned, options, choose, tray, pairs };
}

function replay({ state, options, tape }: ReturnType<typeof visit>) {
  const check = furySim.create(options, []);
  const events: FuryEvent[] = [];
  while (check.step < state.step) {
    const action = tape.get(check.step);
    events.length = 0;
    furySim.step(check, action ?? [], events);
    assert.notEqual(check.phase, 'dead');
  }
  assert.equal(stateHash(check), stateHash(state));
}

void test('the spectator highlights its preferred available perk, falls back to the first card, and skips an empty tray', () => {
  assert.equal(spectatorChoice(['heavy', 'spikes', 'beater', 'lucky']), 2);
  assert.equal(spectatorChoice(['spikes', 'beans']), 0);
  assert.equal(spectatorChoice([]), -1);
});

void test('a watched opening pays for SPECIAL, shows the offered gear, and picks Bowling Shoes before the trip', () => {
  const opening = visit(1);
  const { tape, state } = opening;
  assert.ok((state.tally.lastSpecial?.uses ?? 0) >= 1);
  assert.deepEqual(state.perks, ['pinball']);
  assert.equal(opening.tray, Math.round(0.75 / STEP));
  assert.equal(tape.has(0), false);
  assert.ok(state.tally.perfects >= 5);
  replay(opening);
});

function checkScrap(
  s: FuryState,
  decide: ReturnType<typeof createFurySpectator>,
) {
  const yard = s.demolition;
  if (!yard) assert.fail('Missing bonus round');
  const events: FuryEvent[] = [];
  const out: FuryAction[] = [];
  let hits = 0;
  let last = -100;
  const deadline = s.step + 30 / STEP;
  while (s.demolition && s.step < deadline) {
    out.length = 0;
    decide(s, out);
    if (out.length) {
      assert.ok(s.step + 1 - s.levelStep >= DEMOLITION_GO);
      assert.deepEqual(out, [exposedSide(yard) === 1 ? 'R' : 'L']);
      assert.ok(s.step - last >= 20);
      last = s.step;
      hits++;
    }
    furySim.step(s, out, events);
  }
  assert.equal(s.phase, 'intro');
  assert.equal(hits * 2, demolitionDamage(yard));
  assert.equal(yard.damage, demolitionDamage(yard));
  assert.equal(
    events.some((ev) => ev.type === 'demolition-timeout'),
    false,
  );
}

void test('a spectator crossing level 15 follows every lit seam and reaches the next intro without a timeout', () => {
  const { state, choose } = visit(15);
  assert.equal(state.demolition?.target, 'trabant');
  checkScrap(state, choose);
});

void test('the spectator suspends the learned chord window through demolition after level 30', () => {
  const { state, choose } = visit(30);
  assert.equal(state.demolition?.target, 'challenger');
  checkScrap(state, choose);
});

void test('the spectator earns the first unlocked POWER and clears both bosses at level 20', () => {
  const { events, earned } = visit(20);
  assert.equal(earned, 1);
  const first = events.find((ev) => ev.type === 'footwork');
  assert.equal(first?.code, FOOTWORK[0]?.code);
  assert.equal(
    events.filter((ev) => ev.type === 'kill' && ev.kind === 'boss').length,
    2,
  );
});

void test('the level 197 spectator keeps the passing VIP out of its POWER combinations', () => {
  const { state } = visit(197);
  assert.equal(state.tally.monstered, 0);
  assert.ok(state.tally.spared >= 1);
});

void test('the spectator earns a good grade without a string of empty kicks on the first overtime stage', () => {
  const { state } = visit(37);
  assert.equal(state.tally.whiffs, 0);
  assert.equal(state.rank, 'S');
});

void test('the level 68 spectator earns POWER on the double bill without kicking an empty lane', () => {
  const run = visit(68);
  assert.equal(run.state.tally.whiffs, 0);
  assert.equal(run.state.rank, 'S');
  assert.equal(
    run.events.filter((e) => e.type === 'kill' && e.kind === 'boss').length,
    2,
  );
  assert.ok(run.events.some((e) => e.type === 'footwork'));
  replay(run);
});

void test('the level 141 spectator answers both opening lanes before committing to POWER', () => {
  const { tape, events } = visit(141);
  assert.deepEqual([...tape.values()].slice(0, 2), [['L'], ['R']]);
  assert.ok(events.some((event) => event.type === 'footwork'));
});

type Down = 'L' | 'R' | 'P' | 'sDown';

function physical(action: FuryAction) {
  if (typeof action === 'object' && 'pick' in action) return;
  if (typeof action === 'object')
    return action.key === 'S' ? 'sDown' : action.key;
  if (action === 'sUp') return;
  if (action === 'X' || action === 'cancel' || action === 'S')
    assert.fail('Unexpected shortcut ' + action);
  return action;
}

function checkHands(tape: Map<number, FuryAction[]>, power: boolean) {
  let previous = -100;
  let pairs = 0;
  const lifts = new Map<number, number>();
  const last = new Map<number, { tick: number; key: Down }>();
  const controls = new InputChords({ ...FURY_CHORDS, active: () => power });
  const end = [...tape.keys()].at(-1) ?? 0;
  for (let tick = 0; tick <= end + 7; tick++) {
    const actions = tape.get(tick) ?? [];
    const action = actions.at(-1);
    const finger = lifts.get(tick);
    if (finger !== undefined) {
      const up = controls.release(finger);
      assert.deepEqual(actions, up === undefined ? [] : [up]);
      continue;
    }
    if (!action) continue;
    assert.notEqual(action, 'sUp');
    const key = physical(action);
    if (!key) continue;
    const thumb = key === 'L' || key === 'P' ? 0 : 1;
    const before = last.get(thumb);
    if (before)
      assert.ok(
        tick - before.tick >= (key === before.key ? 20 : 29),
        'thumb at ' + tick,
      );
    last.set(thumb, { tick, key });
    const ms = tick * STEP * 1000;
    const stale = controls.interruption(ms);
    const down = controls.press(thumb, key, ms);
    assert.deepEqual(
      actions,
      stale ? [stale, down] : [down],
      'physical edges at tick ' + tick,
    );
    // The mapper emits an up only for SPECIAL. Lift every other finger too.
    lifts.set(tick + 7, thumb);
    if (typeof action === 'object') {
      assert.ok(tick - previous <= CHORD_TICKS);
      pairs++;
    } else assert.ok(tick - previous >= 8);
    previous = tick;
  }
  return pairs;
}

void test('level 200 leaves each thumb time to lift and change pads between earned acts and replays', () => {
  const trial = visit(200);
  const paid = trial.events.filter((ev) => ev.type === 'footwork');
  const known = FOOTWORK.slice(0, trial.earned);
  assert.ok(new Set(paid.map((ev) => ev.code)).size >= 3);
  for (const ev of paid) assert.ok(known.some((act) => act.code === ev.code));
  assert.equal(
    trial.events.some((ev) => ev.type === 'switchTricks'),
    false,
  );
  assert.ok(trial.pairs > 0);
  assert.deepEqual(trial.tape.get(233), ['cancel', 'R']);
  replay(trial);
});
