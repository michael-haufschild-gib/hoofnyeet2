import assert from 'node:assert/strict';
import test from 'node:test';
import { game, rig, settled } from './support/rig.ts';

void test('the host unlocks audio inside the gesture handler fakePlatform delivers, before its action, so a context that starts only on user activation runs', async () => {
  const r = rig();
  const run = r.host.start(game(), { seed: 7, level: 1 });
  await settled(run);
  assert.deepEqual(
    [r.host.audio.device.state, r.context.resumeCalls],
    ['locked', 0],
  );
  r.platform.press('L', 1010);
  await r.context.settle();
  assert.deepEqual(
    [r.host.audio.device.state, r.context.resumeCalls],
    ['locked', 1],
  );
  r.context.gesture(() => {
    r.platform.press('R', 1020, 'keydown');
    assert.equal(r.context.resumeCalls, 2);
  });
  await r.context.settle();
  assert.equal(r.host.audio.device.state, 'running');
});

void test('the host unlocks on a gesture that maps to no action, a tap outside every zone, as on the page', async () => {
  const r = rig();
  await settled(r.host.start(game(), { seed: 7, level: 1 }));
  r.context.gesture(() => r.platform.input.gesture('touchend'));
  await r.context.settle();
  assert.deepEqual(
    [r.host.audio.device.state, r.context.resumeCalls],
    ['running', 1],
  );
});
