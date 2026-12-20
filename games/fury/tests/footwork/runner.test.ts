import assert from 'node:assert/strict';
import test from 'node:test';
import {
  InputLogRecorder,
  Runner,
  stateHash,
} from '../../../../packages/core/src/index';
import { ManualClock } from '../../../../packages/testkit/src/index';
import { furySim, type FuryAction } from '../../src/sim/def';
import type { FuryEvent } from '../../src/sim/types/types';
import { STEP } from '../../src/sim/tuning';
import { lessonWave, marchingSheep } from '../combat/entrants';
import { replayFury } from '../support/golden';

const boot: [number, FuryAction][] = [
  [200, 'L'],
  [223, 'L'],
  [247, 'P'],
  [270, 'R'],
  [294, 'P'],
  [317, 'R'],
  [338, 'sDown'],
  [339, 'sUp'],
  [342, { key: 'P', held: 'S' }],
  [355, 'sDown'],
  [356, 'sUp'],
];

const chain: [number, FuryAction][] = [
  ...boot,
  [360, 'R'],
  [381, 'R'],
  [399, 'P'],
  [421, 'sDown'],
  [422, 'sUp'],
  [435, 'L'],
  [456, 'L'],
  [474, 'P'],
  [491, 'sDown'],
  [493, 'sUp'],
];
function perform(hz: number, inputs = boot) {
  const clock = new ManualClock(1000);
  const incoming: FuryEvent[] = [];
  const options = {
    seed: 11,
    resume: { ...furySim.create({ seed: 11 }, []).checkpoint, stop: 27 },
  };
  const state = furySim.create(options, incoming);
  const log = new InputLogRecorder<FuryAction, typeof options>(
    furySim,
    options,
    state,
    incoming,
  );
  const runner = new Runner(furySim, state, { clock, stall: 'play-on', log });
  const frame = 120 / hz;
  for (const [tick, action] of inputs)
    runner.input(action, clock.ms + (tick - 0.25) * STEP * 1000);
  clock.advance(0.25 * STEP);
  for (let t = frame; t <= 600; t += frame) {
    clock.advance(frame * STEP);
    runner.frame(() => {});
  }
  const tape = log.log();
  assert.deepEqual(tape.inputs, inputs);
  assert.equal(runner.dropped, 0);
  const run = replayFury(tape);
  assert.equal(run.mismatch, null);
  assert.equal(stateHash(run.state), stateHash(state));
  const launches = run.events.flatMap(([tick, e]) =>
    e.type === 'special' && e.stage === 'fire' ? [[tick, e.footwork]] : [],
  );
  const first = [359, { code: 'LLRR.LLR', side: -1 }];
  assert.deepEqual(
    launches,
    inputs === boot
      ? [first]
      : [
          first,
          [425, { code: 'LLRR.RR', side: 1 }],
          [495, { code: 'LLRR.LL', side: -1 }],
        ],
  );
  assert.equal(state.tally.lastSpecial, undefined);
  return tape;
}

void test('a stamped Boot of Justice with a released S-first pair replays identically at 30, 60 and 120 Hz', () => {
  const reference = perform(120);
  assert.deepEqual(perform(30), reference);
  assert.deepEqual(perform(60), reference);
});

void test('three overlapping commands keep their input ticks and complete replay at 15, 30, 60 and 120 Hz', () => {
  const reference = perform(120, chain);
  for (const hz of [15, 30, 60])
    assert.deepEqual(perform(hz, chain), reference);
});

void test('a cancel stamped on the first resumed tick prevents a paused gold S firing during a late frame', () => {
  const state = lessonWave(20);
  marchingSheep(state, 3, -1);
  const clock = new ManualClock(1000);
  const runner = new Runner(furySim, state, { clock, stall: 'play-on' });
  runner.input('sDown', clock.ms + 1);
  clock.advance(4.25 * STEP);
  runner.frame(() => {});
  assert.equal(state.meter.solo?.kind, 'gold');
  runner.pause('user');
  clock.advance(1);
  runner.resume();
  runner.input('cancel', clock.ms + 1);
  clock.advance(12 * STEP);
  runner.frame(() => {});
  assert.equal(runner.dropped, 0);
  assert.equal(state.meter.solo, undefined);
  assert.equal(state.meter.special, undefined);
  assert.equal(state.footwork, undefined);
});
