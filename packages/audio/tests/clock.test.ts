import assert from 'node:assert/strict';
import test from 'node:test';
import type { ClockPort } from '@kiln/core';
import { createAudioClock, createAudioDevice } from '../src/index.ts';
import { play, rig, running, us } from './support/rig.ts';

void test('with outputLatency 0.2 and live timestamps the clock reads heard time and subtracts the latency once: latencyS is 0.2 and a sound for now + 0.2 starts at currentTime', async () => {
  const { page, context, clock } = await running({ outputLatency: 0.2 });
  play(page, clock, 1);
  assert.equal(clock.source, 'timestamp');
  assert.equal(us(clock.now()), 1_000_000);
  assert.equal(us(clock.latencyS), 200_000);
  assert.equal(us(clock.device(clock.now() + 0.2)), us(context.currentTime));
  assert.equal(us(clock.device(clock.now())), us(context.currentTime - 0.2));
});

void test('with {0, 0} timestamps the clock falls back to currentTime less baseLatency and outputLatency, reading what live timestamps read when baseLatency is 0', async () => {
  const zero = await running({ outputLatency: 0.2, timestamps: 'zero' });
  play(zero.page, zero.clock, 1);
  assert.equal(zero.clock.source, 'latency');
  assert.equal(us(zero.clock.now()), 1_000_000);
  assert.equal(us(zero.clock.latencyS), 200_000);
  assert.equal(
    us(zero.clock.device(zero.clock.now() + 0.2)),
    us(zero.context.currentTime),
  );
  const based = await running({
    outputLatency: 0.2,
    baseLatency: 0.01,
    timestamps: 'zero',
  });
  play(based.page, based.clock, 1);
  assert.equal(us(based.clock.latencyS), 210_000);
  assert.equal(
    us(based.clock.device(based.clock.now() + 0.21)),
    us(based.context.currentTime),
  );
});

void test('timestamps that are missing, ahead of currentTime, over 0.5 s stale or behind the last one used are refused for the latency fallback', async () => {
  const none = await running({ outputLatency: 0.2, timestamps: 'none' });
  none.clock.now();
  assert.equal(none.clock.source, 'latency');
  const ahead = await running({ outputLatency: -0.01 });
  ahead.clock.now();
  assert.equal(ahead.clock.source, 'latency');
  const stale = await running({ outputLatency: 0.2 });
  stale.page.frame(stale.page.ms + 1000);
  stale.context.timestampLagMs = 290;
  stale.clock.now();
  assert.equal(stale.clock.source, 'timestamp');
  stale.page.frame(stale.page.ms + 1000);
  stale.context.timestampLagMs = 400;
  stale.clock.now();
  assert.equal(stale.clock.source, 'latency');
  const back = await running({ outputLatency: 0.2 });
  play(back.page, back.clock, 1);
  back.context.timestampLagMs = 100;
  back.clock.now();
  assert.equal(back.clock.source, 'latency');
});

void test('timestamps with a zero contextTime or a zero performanceTime are refused for the latency fallback, which reads on as it does with {0, 0}', async () => {
  const frame = await running({ timestamps: 'zero-context-time' });
  play(frame.page, frame.clock, 0.25);
  assert.equal(frame.clock.source, 'latency');
  assert.equal(us(frame.clock.now()), 250_000);
  const time = await running({
    outputLatency: 0.2,
    timestamps: 'zero-performance-time',
  });
  play(time.page, time.clock, 1);
  assert.equal(time.clock.source, 'latency');
  assert.equal(us(time.clock.now()), 1_000_000);
});

void test('a timestamp read 30 ms after it was taken is carried on by page time, so the clock reads what a fresh one gives', async () => {
  const fresh = await running({ outputLatency: 0.2 });
  const late = await running({ outputLatency: 0.2 });
  late.context.timestampLagMs = 30;
  play(fresh.page, fresh.clock, 1);
  play(late.page, late.clock, 1);
  assert.equal(late.clock.source, 'timestamp');
  assert.equal(us(late.clock.now()), us(fresh.clock.now()));
  assert.equal(us(late.clock.latencyS), 200_000);
});

void test('a 30 ms calibration slews in at 20 ms per second of page time whether the clock is read every frame or every quarter second, and stops at 30 ms', async () => {
  for (const frameS of [1 / 60, 0.25]) {
    const { page, clock } = await running({ outputLatency: 0.2 });
    clock.calibrate(0.03);
    const ahead = (elapsed: number) =>
      us(play(page, clock, elapsed, frameS).at(-1) ?? 0) -
      us(page.ms / 1000 - 1);
    assert.equal(ahead(0.5), 10_000, `frames of ${frameS} s`);
    assert.equal(ahead(1), 30_000, `frames of ${frameS} s`);
    assert.equal(ahead(1.5), 30_000, `frames of ${frameS} s`);
  }
});

void test('on the latency fallback, heard time falling back 30 ms (outputLatency 0.2 to 0.23) slews the clock back at 20 ms per second, and no reading goes back', async () => {
  const { page, context, clock } = await running({
    outputLatency: 0.2,
    timestamps: 'zero',
  });
  play(page, clock, 1);
  context.outputLatency = 0.23;
  const readings = [clock.now(), ...play(page, clock, 2)];
  assert.ok(
    readings.every((t, i) => i === 0 || t >= (readings[i - 1] ?? 0)),
    'never back',
  );
  assert.equal(us(readings[30] ?? 0) - us(1.5), -10_000);
  assert.equal(us(clock.now()) - us(3), -30_000);
});

void test('the step threshold is 50 ms: a 60 ms calibration steps at once, a 40 ms one slews in at 20 ms per second', async () => {
  const stepped = await running({ outputLatency: 0.2 });
  play(stepped.page, stepped.clock, 1);
  stepped.clock.calibrate(0.06);
  assert.equal(us(stepped.clock.now()), 1_060_000);
  const slewed = await running({ outputLatency: 0.2 });
  play(slewed.page, slewed.clock, 1);
  slewed.clock.calibrate(0.04);
  assert.equal(us(slewed.clock.now()), 1_000_000);
  play(slewed.page, slewed.clock, 1);
  assert.equal(us(slewed.clock.now()), 2_020_000);
  play(slewed.page, slewed.clock, 1);
  assert.equal(us(slewed.clock.now()), 3_040_000);
});

void test('a correction over 50 ms forward steps at once: calibrate(0.2) puts the next reading 0.2 s ahead, a gap the Runner sees', async () => {
  const { page, clock } = await running({ outputLatency: 0.2 });
  play(page, clock, 1);
  clock.calibrate(0.2);
  assert.equal(us(clock.now()), 1_200_000);
  play(page, clock, 1);
  assert.equal(us(clock.now()), 2_200_000);
});

void test('a correction over 50 ms back holds the clock: on the latency fallback, outputLatency 0.02 to 0.2 freezes the reading until heard time catches up 0.18 s later, then it runs on', async () => {
  const { page, context, clock } = await running({
    outputLatency: 0.02,
    timestamps: 'zero',
  });
  play(page, clock, 1);
  const held = clock.now();
  context.outputLatency = 0.2;
  const readings = [clock.now(), ...play(page, clock, 0.25)];
  assert.deepEqual(
    readings.slice(0, 11).map((t) => us(t)),
    Array.from({ length: 11 }, () => us(held)),
  );
  assert.ok((readings[11] ?? 0) > held, 'runs on once caught up');
  assert.equal(us(clock.now()), us(1.25 - 0.18));
});

void test('on live timestamps a latency that grows sends the timestamp back, so it is refused: the clock switches to the fallback with sim time continuous, and back once timestamps pass the last one used', async () => {
  const { page, context, clock } = await running({ outputLatency: 0.02 });
  play(page, clock, 1);
  context.outputLatency = 0.2;
  const switched = play(page, clock, 0.1);
  assert.equal(clock.source, 'latency');
  assert.equal(us(switched.at(-1) ?? 0), 1_100_000);
  play(page, clock, 0.2);
  assert.equal(clock.source, 'timestamp');
  assert.equal(us(clock.now()), 1_300_000);
});

void test('a suspended device holds the clock, not running while page time goes on, and after resume sim time goes on from the held reading', async () => {
  const { page, context, device, clock } = await running({
    outputLatency: 0.2,
  });
  play(page, clock, 1);
  void device.suspend();
  await context.settle();
  const held = clock.now();
  page.frame(page.ms + 5000);
  assert.equal(clock.running, false);
  assert.equal(us(clock.now()), us(held));
  context.gesture(() => void device.resume());
  await context.settle();
  assert.equal(clock.running, true);
  assert.equal(us(clock.now()), us(held));
  play(page, clock, 0.5);
  assert.equal(us(clock.now()), us(held + 0.5));
});

void test('a switch from the latency fallback to live timestamps keeps sim time continuous though the estimates differ by baseLatency, moving device() 10 ms', async () => {
  const { page, context, clock } = await running({
    outputLatency: 0.2,
    baseLatency: 0.01,
    timestamps: 'zero',
  });
  play(page, clock, 0.5);
  const before = clock.now();
  const scheduled = clock.device(1);
  context.timestamps = 'live';
  const after = play(page, clock, 0.5);
  assert.equal(clock.source, 'timestamp');
  assert.equal(us(after[0] ?? 0), us(before + 1 / 60));
  assert.equal(us(clock.now()), us(before + 0.5));
  assert.equal(us(clock.device(1)) - us(scheduled), 10_000);
});

void test('page time serves until the device first runs, and the switch to the device keeps sim time continuous', async () => {
  const { page, context, device, clock } = rig({ outputLatency: 0.2 });
  clock.rebase(0);
  play(page, clock, 1);
  assert.equal(clock.source, 'wall');
  assert.equal(clock.running, true);
  assert.equal(us(clock.now()), 1_000_000);
  context.gesture(() => device.unlock('pointerup'));
  await context.settle();
  play(page, clock, 0.5);
  assert.equal(clock.source, 'timestamp');
  assert.equal(us(clock.now()), 1_500_000);
});

void test('a device the game suspends before it ever ran holds the clock on wall time, and a gesture resume() goes on from the held reading on the device', async () => {
  const { page, context, device, clock } = rig();
  play(page, clock, 1);
  void device.suspend();
  await context.settle();
  const held = play(page, clock, 1);
  assert.equal(clock.running, false);
  assert.equal(clock.source, 'wall');
  assert.deepEqual(
    held.map((t) => us(t)),
    held.map(() => 1_000_000),
  );
  context.gesture(() => void device.resume());
  await context.settle();
  play(page, clock, 0.5);
  assert.equal(clock.running, true);
  assert.equal(clock.source, 'timestamp');
  assert.equal(us(clock.now()), 1_500_000);
});

void test('an interrupted device holds the clock, and when WebKit restarts it the clock goes on from the held reading', async () => {
  const { page, context, device, clock } = await running({
    outputLatency: 0.2,
  });
  play(page, clock, 1);
  context.interrupt();
  await context.settle();
  assert.equal(device.state, 'interrupted');
  page.frame(page.ms + 3000);
  assert.equal(clock.running, false);
  assert.equal(us(clock.now()), 1_000_000);
  context.endInterruption();
  await context.settle();
  play(page, clock, 0.25);
  assert.equal(us(clock.now()), 1_250_000);
});

void test('a calibration set while the device is suspended still slews in after resume, and a slew under way goes on across a source switch', async () => {
  const paused = await running({ outputLatency: 0.2 });
  play(paused.page, paused.clock, 1);
  void paused.device.suspend();
  await paused.context.settle();
  paused.clock.calibrate(0.03);
  paused.page.frame(paused.page.ms + 2000);
  paused.context.gesture(() => void paused.device.resume());
  await paused.context.settle();
  assert.equal(us(paused.clock.now()), 1_000_000);
  play(paused.page, paused.clock, 2);
  assert.equal(us(paused.clock.now()), 3_030_000);
  const switching = await running({ outputLatency: 0.2, baseLatency: 0.01 });
  switching.clock.calibrate(0.03);
  play(switching.page, switching.clock, 0.5);
  switching.context.timestamps = 'zero';
  play(switching.page, switching.clock, 1.5);
  assert.equal(switching.clock.source, 'latency');
  assert.equal(us(switching.clock.now()), 2_030_000);
});

void test('currentTime moving in 10 ms chunks reads as a smooth clock: every 60 Hz frame advances within 0.34 ms of 1/60 s and stays within 12 ms of page time', async () => {
  const { page, clock } = await running({ timestamps: 'zero', quantumS: 0.01 });
  const start = clock.now();
  const readings = [start, ...play(page, clock, 3)];
  const steps = readings.slice(1).map((t, i) => t - (readings[i] ?? 0));
  assert.ok(
    steps.every((step) => Math.abs(step - 1 / 60) <= 0.00034),
    String(steps.find((step) => Math.abs(step - 1 / 60) > 0.00034)),
  );
  assert.ok(
    readings.every((t, i) => Math.abs(t - start - i / 60) <= 0.012),
    'tracks page time',
  );
});

void test('at() maps an input stamped 50 ms before the reading to 50 ms before now(), and rebase(5) makes the clock read 5 and run on from there', async () => {
  const { page, clock } = await running({ outputLatency: 0.2 });
  const port: ClockPort = clock;
  play(page, clock, 1);
  assert.equal(us(port.at(page.ms - 50)), us(clock.now() - 0.05));
  port.rebase(5);
  assert.equal(us(port.now()), 5_000_000);
  play(page, clock, 0.5);
  assert.equal(us(port.now()), 5_500_000);
});

void test('rebase(5) half a second after the last reading makes the very next reading 5, not 5.5', async () => {
  const { page, clock } = await running({ outputLatency: 0.2 });
  play(page, clock, 1);
  page.frame(page.ms + 500);
  clock.rebase(5);
  assert.equal(us(clock.now()), 5_000_000);
  play(page, clock, 0.5);
  assert.equal(us(clock.now()), 5_500_000);
});

void test('dispose() stops a clock watching its device: 100 ms after a restart, a live clock has gone on from the restart and a disposed one, unaware of it, reads the held value', async () => {
  const { page, context, device, clock } = await running({
    outputLatency: 0.2,
  });
  const gone = createAudioClock(device, page);
  gone.rebase(0);
  play(page, clock, 1);
  assert.equal(us(gone.now()), 1_000_000);
  gone.dispose();
  void device.suspend();
  await context.settle();
  page.frame(page.ms + 1000);
  assert.equal(us(clock.now()), 1_000_000);
  assert.equal(us(gone.now()), 1_000_000);
  context.gesture(() => void device.resume());
  await context.settle();
  page.frame(page.ms + 100);
  assert.equal(us(clock.now()), 1_100_000);
  assert.equal(us(gone.now()), 1_000_000);
});

void test('a device without a context leaves the clock on page time for good, running, with latencyS 0', () => {
  const { page } = rig();
  const bare = createAudioClock(
    createAudioDevice(() => null),
    page,
  );
  play(page, bare, 1);
  assert.equal(bare.source, 'wall');
  assert.equal(bare.running, true);
  assert.equal(us(bare.now()), 1_000_000);
  assert.equal(bare.latencyS, 0);
});

void test('calibrate refuses an offset that is not a finite number of seconds', async () => {
  const { clock } = await running();
  assert.throws(() => clock.calibrate(Number.NaN), /AGENT FIX/);
  assert.throws(() => clock.calibrate(Number.POSITIVE_INFINITY), /AGENT FIX/);
});

void test('a lost context returns to page time at the exact input stamp while the owner closing the device holds its clock', async () => {
  const lost = await running({ outputLatency: 0.2 });
  const closed = await running({ outputLatency: 0.2 });
  for (const { page, clock } of [lost, closed]) play(page, clock, 1);
  lost.page.frame(lost.page.ms + 40);
  await lost.context.close();
  await lost.context.settle();
  await closed.device.close();
  lost.page.frame(lost.page.ms + 500);
  closed.page.frame(closed.page.ms + 500);
  assert.equal(us(lost.clock.at(lost.page.ms - 500)), 1_040_000);
  assert.equal(us(lost.clock.now()), 1_540_000);
  assert.equal(lost.clock.source, 'wall');
  assert.equal(lost.clock.latencyS, 0);
  assert.equal(lost.clock.running, true);
  assert.equal(closed.clock.running, false);
  assert.equal(us(closed.clock.now()), 1_000_000);
});
