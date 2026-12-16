import assert from 'node:assert/strict';
import test from 'node:test';
import { type FrameContext } from '../src/index.ts';
import { FRAME, msAt, play, setup } from './support/runner-harness.ts';

void test('now never goes back: a clock that slews back holds the sim and the picture until it catches up', () => {
  const { clock, runner } = setup();
  clock.advance(0.1 + 0.004);
  const before = play(runner);
  clock.set(0.06);
  const held = play(runner);
  assert.equal(held.stepped, 0);
  assert.equal(held.ctx.renderTime, before.ctx.renderTime);
  assert.equal(held.ctx.alpha, before.ctx.alpha);
  clock.advance(0.04);
  const still = play(runner);
  assert.equal(still.stepped, 0);
  assert.equal(still.ctx.renderTime, before.ctx.renderTime);
  clock.advance(0.02);
  assert.deepEqual(play(runner).ticks, [13, 14]);
});

void test('the drop floor is a clock time: while a clock that slewed back reads below the last rebase point, taps stamped then are dropped', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.25);
  play(runner);
  clock.advance(0.375);
  assert.equal(play(runner).stall, 'rebased');
  clock.advance(0.125);
  play(runner);
  assert.equal(runner.tick, 45);
  clock.set(0.125);
  runner.input('L', clock.ms);
  clock.advance(0.1875);
  runner.input('R', clock.ms);
  clock.advance(0.125);
  play(runner);
  assert.equal(runner.dropped, 1);
  assert.deepEqual(state.applied, [[46, 'R']]);
});

void test('a stopped clock steps nothing and its commands wait; once it runs again stepping goes on from the frozen time', () => {
  const { clock, runner, state } = setup();
  clock.advance(0.1);
  play(runner);
  clock.stop();
  runner.input({ pick: 1 }, null);
  clock.advance(0.5);
  assert.equal(clock.running, false);
  const stopped = play(runner);
  assert.equal(stopped.stepped, 0);
  assert.equal(stopped.stall, 'none');
  assert.equal(runner.pending, 1);
  clock.start();
  clock.advance(FRAME);
  assert.deepEqual(play(runner).ticks, [13, 14]);
  assert.deepEqual(state.applied, [[13, { pick: 1 }]]);
});

void test('alpha is how far the clock is past the last tick, in [0, 1], and renderTime is the clock inside [tick / hz, time + 1 / hz]', () => {
  const { clock, runner } = setup();
  clock.advance(0.1 + 0.004);
  const { ctx } = play(runner);
  assert.equal(ctx.tick, 12);
  assert.equal(ctx.hz, 120);
  assert.equal(ctx.simTime, 0.1);
  assert.equal(ctx.renderTime, clock.now());
  assert.ok(Math.abs(ctx.alpha - 0.48) < 1e-9, String(ctx.alpha));
  clock.set(0.05);
  const low = play(runner).ctx;
  assert.equal(low.renderTime, ctx.renderTime);
  assert.ok(low.alpha >= 0 && low.alpha <= 1);
});

void test('once sim time freezes, renderTime stops at time + 1 / hz and alpha at 0 while ticks go on', () => {
  const { clock, runner, state } = setup();
  runner.input('die', msAt(clock, 0.0498));
  clock.advance(0.1);
  play(runner);
  assert.equal(state.time, 5 / 120);
  const frames: FrameContext[] = [];
  for (let i = 0; i < 3; i += 1) {
    clock.advance(FRAME);
    frames.push({ ...play(runner).ctx });
  }
  assert.deepEqual(
    frames.map((f) => f.tick),
    [14, 16, 18],
  );
  for (const f of frames) {
    assert.equal(f.simTime, 5 / 120);
    assert.equal(f.renderTime, 5 / 120 + 1 / 120);
    assert.equal(f.alpha, 0);
  }
});
