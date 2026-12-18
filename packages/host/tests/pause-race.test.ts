import assert from 'node:assert/strict';
import test from 'node:test';
import { metronomeTaps } from '../../testkit/src/index.ts';
import { game, play, rig, settled, type Tap } from './support/rig.ts';

const O = { seed: 7, level: 1 } as const;

void test("pause() then resume() in one task, while the pause's suspend is still in flight, ends with the device and its context running, and the first beat's hit after it still sounds its cue and the beat tick", async () => {
  const r = rig();
  const run = r.host.start(game([], { clock: 'audio' }), O);
  await settled(run);
  r.context.gesture(() => r.platform.input.gesture('keydown'));
  await r.context.settle();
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
