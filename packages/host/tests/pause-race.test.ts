import assert from 'node:assert/strict';
import test from 'node:test';
import { metronomeTaps } from '../../testkit/src/index.ts';
import { game, play, rig, settled, type Tap } from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;

async function liveRun(gesture: 'keydown' | 'pointerup') {
  const r = rig();
  const run = r.host.start(game([], { clock: 'audio' }), O);
  await settled(run);
  r.context.gesture(() => r.platform.input.gesture(gesture));
  await r.context.settle();
  return { r, run };
}

void test("pause() then resume() in one task, while the pause's suspend is still in flight, ends with the device and its context running, and the first beat's hit after it still sounds its cue and the beat tick", async () => {
  const { r, run } = await liveRun('keydown');
  r.context.gesture(() => {
    run.pause();
    run.resume();
  });
  await r.context.settle();
  assert.deepEqual(
    [run.status.get().kind, r.host.audio.device.state, r.context.state],
    ['running', 'running', 'running'],
  );
  const zero = r.platform.frames.ms;
  const taps: Tap[] = metronomeTaps(O).map(([atS, lane]) => [
    zero + atS * 1000,
    lane,
  ]);
  play(r.platform, 60, zero + 600, taps);
  assert.deepEqual(
    [r.context.started.length, run.ui.get()],
    [2, { hits: 1, misses: 0, left: 7 }],
  );
});

void test('a loading hold drops taps, then the next beat lands on the same running audio clock without another gesture', async () => {
  const { r, run } = await liveRun('pointerup');
  const zero = r.platform.frames.ms;
  play(r.platform, 60, zero + 100);
  run.pause('loading');
  r.platform.press('R', zero + 200);
  play(r.platform, 60, zero + 1100);
  await r.context.settle();
  assert.deepEqual(
    [run.log().end, r.kiln.current?.dropped(), r.context.suspendCalls],
    [12, 1, 0],
  );
  run.resume('loading');
  const taps: Tap[] = metronomeTaps(O).map(([atS, lane]) => [
    zero + 1000 + atS * 1000,
    lane,
  ]);
  play(r.platform, 60, zero + 1600, taps);
  assert.deepEqual(
    [run.log().inputs, run.ui.get(), r.context.resumeCalls],
    [[[60, taps[0]?.[1]]], { hits: 1, misses: 0, left: 7 }, 1],
  );
});

void test('a hidden page suspends during loading and the completed load cannot wake it on return or after quit', async () => {
  const { r, run } = await liveRun('pointerup');
  run.pause('loading');
  r.platform.emit('hidden');
  r.platform.emit('visible');
  await r.context.settle();
  run.resume('loading');
  assert.deepEqual(
    [run.status.get(), r.host.audio.device.state, r.context.suspendCalls],
    [{ kind: 'paused', reasons: ['hidden'] }, 'suspended', 1],
  );
  run.dispose();
  run.resume('loading');
  assert.deepEqual(
    [run.status.get().kind, r.context.resumeCalls],
    ['disposed', 1],
  );
});
