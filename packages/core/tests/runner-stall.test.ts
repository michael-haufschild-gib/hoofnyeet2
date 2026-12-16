import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STALL, Runner, type StallPolicy } from '../src/index.ts';
import { FRAME, msAt, play, setup } from './support/runner-harness.ts';
import { freshTally, tallySim } from './support/tally-sim.ts';
import { ManualClock } from './support/testkit.ts';

type Run = ReturnType<typeof setup>;

/** Steps on in 0.25 s frames (30 ticks each, never a skip) until sim time reaches `s`. */
function runTo({ clock, runner }: Run, s: number): void {
  while (runner.tick / 120 < s && !runner.paused) {
    clock.advance(0.25);
    play(runner);
  }
}

/** A 0.5 s gap, over rebaseS and under pauseS; returns what the stall policy did. */
function gap({ clock, runner }: Run): string {
  clock.advance(0.5);
  return play(runner).stall;
}

void test('a gap of exactly 0.25 s is caught up in one frame of 30 ticks at 120 Hz', () => {
  const { clock, runner } = setup();
  clock.advance(0.25);
  const caught = play(runner);
  assert.equal(caught.stepped, 30);
  assert.equal(caught.stall, 'none');
  assert.deepEqual(DEFAULT_STALL, {
    rebaseS: 0.25,
    pauseS: 1,
    stalls: 3,
    windowS: 10,
  });
});

void test('a gap over 0.25 s is skipped: no ticks, the clock rebased to tick / hz, then stepping resumes from there', () => {
  const { clock, runner } = setup();
  clock.advance(0.25);
  play(runner);
  clock.advance(0.25 + 1 / 1024);
  const skipped = play(runner);
  assert.equal(skipped.stall, 'rebased');
  assert.equal(skipped.stepped, 0);
  assert.deepEqual(clock.rebases, [0, 0.25]);
  assert.equal(clock.now(), 0.25);
  assert.equal(skipped.ctx.renderTime, 0.25);
  clock.advance(FRAME);
  const next = play(runner);
  assert.deepEqual(next.ticks, [31, 32]);
  assert.equal(next.stall, 'none');
});

void test('a skip drops the taps stamped in the skipped span but keeps untimed commands and later taps', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.25);
  play(runner);
  clock.advance(0.1);
  runner.input('L', clock.ms);
  runner.input({ pick: 1 }, null);
  clock.advance(0.3);
  assert.equal(play(runner).stall, 'rebased');
  assert.equal(runner.dropped, 1);
  runner.input('R', clock.ms + 10);
  clock.advance(FRAME);
  play(runner);
  assert.deepEqual(state.applied, [
    [31, { pick: 1 }],
    [32, 'R'],
  ]);
});

void test('a gap of exactly 1 s is still skipped; only a longer one pauses', () => {
  const { clock, runner } = setup();
  clock.advance(1);
  assert.equal(play(runner).stall, 'rebased');
  clock.advance(1 + 1 / 1024);
  assert.equal(play(runner).stall, 'paused');
});

void test('a gap over 1 s pauses the run for a stall: nothing steps until resume, and the picture holds', () => {
  const { clock, runner } = setup();
  clock.advance(0.1);
  const before = play(runner);
  runner.input('L', clock.ms + 1);
  clock.advance(1.5);
  const stalled = play(runner);
  assert.equal(stalled.stall, 'paused');
  assert.equal(stalled.stepped, 0);
  assert.deepEqual(runner.reasons, ['stall']);
  assert.equal(runner.paused, true);
  assert.equal(runner.dropped, 1);
  assert.deepEqual(stalled.ctx, before.ctx);
  clock.advance(5);
  const held = play(runner);
  assert.equal(held.stepped, 0);
  assert.equal(held.stall, 'none');
  assert.deepEqual(held.ctx, before.ctx);
});

void test('the third skip within 10 s of sim time pauses the run instead of skipping again', () => {
  const { clock, runner } = setup();
  const stalls: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    clock.advance(0.5);
    stalls.push(play(runner).stall);
    clock.advance(FRAME);
    play(runner);
  }
  assert.deepEqual(stalls, ['rebased', 'rebased', 'paused']);
  assert.deepEqual(runner.reasons, ['stall']);
});

void test('the skip count slides with sim time: skips at 0.25, 5.25 and 11.25 s are skipped, and the one at 12.25 s, the third within 10 s, pauses', () => {
  const run = setup();
  const stalls: string[] = [];
  for (const at of [0.25, 5.25, 11.25, 12.25]) {
    runTo(run, at);
    assert.equal(run.runner.tick, at * 120);
    stalls.push(gap(run));
  }
  assert.deepEqual(stalls, ['rebased', 'rebased', 'rebased', 'paused']);
  assert.deepEqual(run.runner.reasons, ['stall']);
});

void test('a skip exactly 10 s of sim time after an earlier one still counts toward the stall', () => {
  const run = setup();
  const stalls: string[] = [];
  for (const at of [0.25, 5.25, 10.25]) {
    runTo(run, at);
    stalls.push(gap(run));
  }
  assert.deepEqual(stalls, ['rebased', 'rebased', 'paused']);
});

void test('resume() starts the skip count afresh: after a stall pause it takes three more skips to pause again', () => {
  const run = setup();
  const { clock, runner } = run;
  const stalls: string[] = [];
  for (let round = 0; round < 2; round += 1) {
    runner.resume();
    for (let i = 0; i < 3; i += 1) {
      stalls.push(gap(run));
      clock.advance(FRAME);
      play(runner);
    }
  }
  assert.deepEqual(stalls, [
    'rebased',
    'rebased',
    'paused',
    'rebased',
    'rebased',
    'paused',
  ]);
});

void test('skips more than 10 s of sim time apart never add up to a stall pause', () => {
  const { clock, runner } = setup();
  const stalls: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    clock.advance(0.5);
    stalls.push(play(runner).stall);
    for (let frame = 0; frame < 6 * 60; frame += 1) {
      clock.advance(FRAME);
      play(runner);
    }
  }
  assert.deepEqual(stalls, ['rebased', 'rebased', 'rebased', 'rebased']);
  assert.equal(runner.paused, false);
});

void test('a policy of one stall pauses on the first skip, and a malformed policy or rate is refused', () => {
  const { clock, runner } = setup({ ...DEFAULT_STALL, stalls: 1 });
  clock.advance(0.4);
  assert.equal(play(runner).stall, 'paused');
  const bad = (stall: StallPolicy) => () =>
    new Runner(tallySim, freshTally().state, {
      clock: new ManualClock(),
      stall,
    });
  assert.throws(bad({ ...DEFAULT_STALL, stalls: 0 }), /\[AGENT FIX\].*stalls/);
  assert.throws(bad({ ...DEFAULT_STALL, pauseS: 0.1 }), /rebaseS <= pauseS/);
  assert.throws(
    () =>
      new Runner({ ...tallySim, hz: 0 }, freshTally().state, {
        clock: new ManualClock(),
      }),
    /SimDef.hz is 0/,
  );
});

void test('input while paused is dropped and counted, and so is everything queued when the pause starts', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  runner.input('L', clock.ms + 2);
  runner.input({ pick: 1 }, null);
  runner.pause('user');
  runner.input('R', clock.ms + 4);
  clock.advance(0.2);
  assert.equal(play(runner).stepped, 0);
  assert.equal(runner.dropped, 3);
  assert.equal(runner.pending, 0);
  assert.deepEqual(state.applied, []);
});

void test('pause reasons add up and one resume clears them all, continuing from the frozen instant without catching up', () => {
  const { clock, runner } = setup();
  clock.advance(0.1);
  play(runner);
  runner.pause('hidden');
  runner.pause('user');
  runner.pause('hidden');
  assert.deepEqual(runner.reasons, ['hidden', 'user']);
  clock.advance(30);
  runner.resume();
  assert.deepEqual(runner.reasons, []);
  assert.equal(clock.now(), 0.1);
  clock.advance(0.02);
  const next = play(runner);
  assert.deepEqual(next.ticks, [13, 14]);
  runner.resume();
  assert.deepEqual(clock.rebases, [0, 0.1]);
});

void test('the gesture that resumes the run is consumed whether its input arrives before or after resume()', () => {
  for (const order of ['input first', 'resume first']) {
    const { clock, runner, state } = setup();
    clock.advance(0.1);
    play(runner);
    runner.pause('audio-interrupted');
    clock.advance(2);
    const gesture = clock.ms;
    if (order === 'input first') runner.input('L', gesture);
    runner.resume();
    if (order === 'resume first') runner.input('L', gesture);
    runner.input('R', gesture + 10);
    clock.advance(0.05);
    play(runner);
    assert.deepEqual(state.applied, [[14, 'R']], order);
    assert.equal(runner.dropped, 1, order);
  }
});

void test('pausing inside onTick stops the frame at that tick and drops the inputs due later in it', () => {
  const { clock, runner, state } = setup();
  runner.input('L', msAt(clock, 0.08));
  clock.advance(0.1);
  const result = runner.frame((tick) => {
    if (tick === 5) runner.pause('context-lost');
  });
  assert.equal(result.stepped, 5);
  assert.equal(runner.tick, 5);
  assert.equal(runner.dropped, 1);
  assert.deepEqual(state.applied, []);
});

/** A 0.1 s frame whose onTick pauses at tick `at`; returns applied + dropped + pending. */
function pausedFrame({ clock, runner, log }: Run, at: number): number {
  clock.advance(0.1);
  runner.frame((tick) => {
    if (tick === at) runner.pause('user');
  });
  return log.log().inputs.length + runner.dropped + runner.pending;
}

void test('a pause from onTick drops only what is still queued: inputs applied or dropped earlier in the frame are not counted again, so applied + dropped + pending = given', () => {
  const landed = setup();
  landed.runner.input('L', msAt(landed.clock, 0.02));
  assert.equal(pausedFrame(landed, 5), 1);
  assert.deepEqual(landed.state.applied, [[3, 'L']]);
  assert.equal(landed.runner.dropped, 0);

  const late = setup();
  late.clock.advance(0.1);
  play(late.runner);
  late.runner.input('L', msAt(late.clock, -0.5));
  assert.equal(pausedFrame(late, 14), 1);
  assert.equal(late.runner.dropped, 1);

  const mixed = setup();
  mixed.runner.input('L', msAt(mixed.clock, 0.01));
  mixed.runner.input('R', msAt(mixed.clock, 0.02));
  mixed.runner.input('L', msAt(mixed.clock, 0.09));
  assert.equal(pausedFrame(mixed, 5), 3);
  assert.deepEqual(mixed.state.applied, [
    [2, 'L'],
    [3, 'R'],
  ]);
  assert.equal(mixed.runner.dropped, 1);
  assert.equal(mixed.runner.pending, 0);
});

void test('resuming after a pause from onTick continues from the tick it froze on, without catching up the rest of the cut frame', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  const cut = runner.frame((tick) => {
    if (tick === 2) runner.pause('user');
  });
  const held = { ...cut.ctx };
  assert.equal(cut.stepped, 2);
  assert.equal(held.renderTime, 2 / 120);
  assert.equal(held.alpha, 0);
  clock.advance(3);
  runner.resume();
  assert.equal(clock.now(), 2 / 120);
  runner.input('L', clock.ms + 5);
  clock.advance(0.02);
  const next = play(runner);
  assert.deepEqual(next.ticks, [3, 4]);
  assert.deepEqual(state.applied, [[3, 'L']]);
  assert.equal(next.ctx.renderTime, clock.now());
});

void test('a tap waiting for its tick is dropped when the next frame skips: its stamp is worked out again and falls in the skipped span', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  clock.advance(0.004);
  runner.input('L', clock.ms);
  assert.equal(play(runner).stepped, 0);
  assert.equal(runner.pending, 1);
  clock.advance(0.5);
  assert.equal(play(runner).stall, 'rebased');
  clock.advance(FRAME);
  play(runner);
  assert.deepEqual(state.applied, []);
  assert.equal(runner.dropped, 1);
  assert.equal(runner.pending, 0);
});
