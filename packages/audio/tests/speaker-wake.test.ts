import assert from 'node:assert/strict';
import test from 'node:test';
import { createAudioClock } from '../src/index.ts';
import { type FakeAudioContext, running, us } from './support/rig.ts';

// The renderer can return the last pair from before suspension even though
// page time has advanced. Move neither clock while choosing which pair it reports.
function holdSample(
  context: FakeAudioContext,
  old = context.getOutputTimestamp?.(),
) {
  if (!old?.contextTime || !old.performanceTime)
    throw new Error('no old timestamp');
  Object.defineProperty(context, 'getOutputTimestamp', {
    configurable: true,
    value: () => old,
  });
  return () => Reflect.deleteProperty(context, 'getOutputTimestamp');
}

for (const wake of ['gesture', 'interruption', 'controller']) {
  void test(`the ${wake} wake ignores the previous speaker timestamp and advances on the first fresh frame`, async () => {
    const { page, context, device, clock } = await running({
      outputLatency: 0.03,
    });
    const host = createAudioClock(device, page, 'continue');
    page.frame(2000);
    assert.deepEqual([us(clock.now()), us(host.now())], [1000000, 1000000]);
    const fresh = holdSample(context);
    if (wake === 'interruption') context.interrupt();
    else await device.suspend();
    await context.settle();
    page.frame(6000);
    if (wake === 'controller') {
      void device.resume();
      host.rebase(1);
    }
    page.frame(7000);
    if (wake === 'interruption') context.endInterruption();
    else context.gesture(() => void device.resume());
    await context.settle();
    const hostUs = wake === 'controller' ? 2000000 : 1000000;
    for (const c of [clock, host]) {
      assert.deepEqual([c.source, us(c.latencyS)], ['latency', 30000]);
      assert.equal(us(c.device(c.now()) - context.currentTime), -30000);
    }
    assert.deepEqual([us(clock.now()), us(host.now())], [1000000, hostUs]);
    fresh();
    page.frame(7017);
    assert.deepEqual(
      [us(clock.now()), us(host.at(7017))],
      [1017000, hostUs + 17000],
    );
    assert.deepEqual([clock.source, host.source], ['timestamp', 'timestamp']);
    host.dispose();
    clock.dispose();
    await device.close();
  });
}

void test('a speaker timestamp delayed beyond the first zero reading cannot override a new route even on a brief pause', async () => {
  const { page, context, device, clock } = await running({
    outputLatency: 0.2,
  });
  page.frame(2000);
  clock.now();
  await device.suspend();
  const previous = context.getOutputTimestamp?.();
  context.outputLatency = 0.04;
  context.baseLatency = 0.009;
  context.timestamps = 'zero';
  page.frame(2100);
  context.gesture(() => void device.resume());
  await context.settle();
  assert.deepEqual([clock.source, us(clock.latencyS)], ['latency', 49000]);
  const fresh = holdSample(context, previous);
  page.frame(2120);
  assert.deepEqual(
    [us(clock.now()), clock.source, us(clock.latencyS)],
    [1020000, 'latency', 49000],
  );
  fresh();
  context.timestamps = 'live';
  page.frame(2140);
  assert.deepEqual(
    [us(clock.now()), clock.source, us(clock.latencyS)],
    [1040000, 'timestamp', 40000],
  );
});

void test('a genuine timestamp sampled before the restart notice still wins over the reported base latency', async () => {
  const { page, context, clock } = await running({
    outputLatency: 0.03,
    baseLatency: 0.08,
  });
  page.frame(2000);
  clock.now();
  context.interrupt();
  await context.settle();
  page.frame(4000);
  context.endInterruption();
  page.frame(4040);
  context.timestampLagMs = 30;
  await context.settle();
  assert.deepEqual([clock.source, us(clock.latencyS)], ['timestamp', 30000]);
  page.frame(4060);
  assert.equal(us(clock.now()), 1020000);
});

void test('a new run joining after device wake rejects an impossible first timestamp and keeps a real delayed reading', async () => {
  const { page, context, device } = await running({
    outputLatency: 0.03,
    baseLatency: 0.01,
  });
  page.frame(2000);
  const fresh = holdSample(context);
  await device.suspend();
  page.frame(7000);
  context.gesture(() => void device.resume());
  await context.settle();
  const joining = createAudioClock(device, page, 'continue');
  assert.deepEqual([joining.source, us(joining.latencyS)], ['latency', 40000]);
  fresh();
  page.frame(7050);
  context.timestampLagMs = 30;
  const late = createAudioClock(device, page);
  assert.deepEqual([late.source, us(late.latencyS)], ['timestamp', 30000]);
  assert.deepEqual([us(joining.now()), joining.source], [50000, 'timestamp']);
  joining.dispose();
  late.dispose();
});
