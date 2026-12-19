import assert from 'node:assert/strict';
import test from 'node:test';
import { play, rig, us } from './support/rig.ts';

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

for (const refusal of ['wait', 'reject'] as const) {
  const policy = refusal === 'wait' ? 'pending' : 'rejected';
  void test(`a ${policy} resume before first playback restores page time until unlock without shifting input stamps`, async () => {
    const { page, context, device, clock } = rig({
      refusal,
      outputLatency: 0.2,
    });
    play(page, clock, 0.25);
    await device.suspend();
    page.frame(page.ms + 500);
    context.gesture(() => device.unlock('keydown'));
    assert.deepEqual([us(clock.now()), context.resumeCalls], [250_000, 0]);
    void device.resume();
    await context.settle();
    page.frame(page.ms + 200);
    assert.deepEqual(
      [device.state, clock.running, clock.source, us(clock.now())],
      ['locked', true, 'wall', 450_000],
    );
    assert.equal(us(clock.at(page.ms - 10)), 440_000);
    context.gesture(() => device.unlock('pointerup'));
    await context.settle();
    assert.equal(us(clock.at(page.ms - 10)), 440_000);
    play(page, clock, 0.5);
    assert.deepEqual(
      [device.state, clock.source, us(clock.now())],
      ['running', 'timestamp', 950_000],
    );
    context.interrupt();
    await context.settle();
    void device.resume();
    await context.settle();
    page.frame(page.ms + 500);
    assert.deepEqual(
      [device.state, clock.running, us(clock.now())],
      ['interrupted', false, 950_000],
    );
    context.gesture(() => device.unlock('keydown'));
    await context.settle();
    play(page, clock, 0.25);
    assert.deepEqual([device.state, us(clock.now())], ['running', 1_200_000]);
  });
}

void test('a second pause during a pending first resume holds the page clock until the next resume', async () => {
  const { page, context, device, clock } = rig();
  void device.suspend();
  void device.resume();
  await context.settle();
  page.frame(page.ms + 125);
  assert.equal(us(clock.now()), 125_000);
  await device.suspend();
  context.gesture(() => device.unlock('click'));
  await context.settle();
  page.frame(page.ms + 250);
  assert.deepEqual(
    [device.state, us(clock.now()), context.resumeCalls],
    ['suspended', 125_000, 1],
  );
  context.gesture(() => void device.resume());
  await context.settle();
  play(page, clock, 0.125);
  assert.deepEqual([device.state, us(clock.now())], ['running', 250_000]);
});
