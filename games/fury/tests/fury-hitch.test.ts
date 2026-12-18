import assert from 'node:assert/strict';
import test from 'node:test';
import { Runner, type RunnerOptions } from '../../../packages/core/src/index';
import { ManualClock } from '../../../packages/testkit/src/index';
import { type FuryAction, furySim } from '../src/sim/def';
import type { FuryEvent } from '../src/sim/types/types';

/** One display frame at 60 Hz. */
const FRAME = 1 / 60;

/** Fury's sim on a Runner meeting frame gaps by `stall`, with every action it applies and the tick it applies it at. */
function furyRunner(stall: RunnerOptions<FuryAction>['stall']) {
  const clock = new ManualClock(1000);
  const created: FuryEvent[] = [];
  const state = furySim.create({ seed: 11 }, created);
  const applied: [number, FuryAction][] = [];
  const log = {
    input: (tick: number, action: FuryAction) => applied.push([tick, action]),
    stepped: () => {},
  };
  const runner = new Runner(furySim, state, { clock, stall, log });
  return { clock, runner, applied };
}

type Played = ReturnType<typeof furyRunner>;

/** Plays `seconds` of 60 Hz frames. */
function playFor({ clock, runner }: Played, seconds: number) {
  for (let t = 0; t < seconds; t += FRAME) {
    clock.advance(FRAME);
    runner.frame(() => {});
  }
}

void test("Fury's taps stamped inside a 0.45 s frame gap land on the first tick after it on a play-on Runner, and none is dropped", () => {
  const run = furyRunner('play-on');
  const { clock, runner, applied } = run;
  playFor(run, 1);
  const frozen = runner.tick;
  clock.advance(0.15);
  runner.input('L', clock.ms);
  clock.advance(0.15);
  runner.input('R', clock.ms);
  clock.advance(0.15);
  const { stall, stepped } = runner.frame(() => {});
  clock.advance(FRAME);
  runner.frame(() => {});
  assert.deepEqual(
    [stall, stepped, applied, runner.dropped, runner.paused],
    [
      'rebased',
      0,
      [
        [frozen + 1, 'L'],
        [frozen + 1, 'R'],
      ],
      0,
      false,
    ],
  );
});

void test('a play-on Runner plays Fury on through five 0.5 s gaps in ten seconds and a 3 s one, where the default stall policy pauses at the third gap', () => {
  const stalls = (stall: RunnerOptions<FuryAction>['stall']) => {
    const run = furyRunner(stall);
    const seen: string[] = [];
    for (const gap of [0.5, 0.5, 0.5, 0.5, 0.5, 3]) {
      playFor(run, 1.5);
      run.clock.advance(gap);
      seen.push(run.runner.frame(() => {}).stall);
    }
    return [seen, run.runner.reasons];
  };
  assert.deepEqual(stalls('play-on'), [
    ['rebased', 'rebased', 'rebased', 'rebased', 'rebased', 'rebased'],
    [],
  ]);
  assert.deepEqual(stalls(undefined), [
    ['rebased', 'rebased', 'paused', 'none', 'none', 'none'],
    ['stall'],
  ]);
});
