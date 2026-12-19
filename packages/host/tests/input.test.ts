import assert from 'node:assert/strict';
import test from 'node:test';
import { game, MetronomeProbe, play, rig, settled } from './support/rig.ts';

const LEVEL = { seed: 7, level: 1 };

void test('a frame before the next tick previews both key presses and keeps them out of the finished ticks', async () => {
  const { host, platform } = rig();
  const frames: unknown[] = [];
  const def = game([], {
    scene: () => [
      {
        name: 'keys',
        frame(s, f) {
          frames.push([s.tick, f.preview.slice()]);
        },
        dispose() {},
      },
    ],
  });
  const run = host.start(def, LEVEL);
  await settled(run);
  platform.press('L', 1002);
  platform.press('R', 1003);
  platform.frame(1005);
  assert.deepEqual(frames.at(-1), [0, ['L', 'R']]);
  assert.deepEqual(run.log().inputs, []);
  platform.frame(1011);
  assert.deepEqual(frames.at(-1), [1, []]);
  assert.deepEqual(run.log().inputs, [
    [1, 'L'],
    [1, 'R'],
  ]);
  run.dispose();
});

void test('a mouse-only action reaches the log on its stamped tick and pause keeps the binding through resume', async () => {
  const { host, platform } = rig();
  const input = { mouse: { 1: 'R' }, pause: ['Escape'] } as const;
  const run = host.start(game([], { input }), LEVEL);
  await settled(run);
  play(platform, 60, 1600, [[1500, 'R']]);
  assert.deepEqual(run.log().inputs, [[60, 'R']]);
  platform.input.pause();
  assert.deepEqual(run.status.get(), { kind: 'paused', reasons: ['user'] });
  assert.deepEqual(platform.input.map, input);
  run.resume();
  assert.deepEqual(run.status.get(), { kind: 'running' });
  assert.deepEqual(platform.input.map, input);
  run.dispose();
});

void test('the host releases its map at results, failure and disposal and binds it again on retry', async () => {
  for (const phase of ['failed', 'ended'] as const) {
    const { host, platform } = rig();
    const def =
      phase === 'failed' ? game([new MetronomeProbe('boom', [], 1)]) : game();
    const run = host.start(def, LEVEL);
    assert.equal(platform.input.map, null);
    await settled(run);
    assert.deepEqual(platform.input.map, def.input);
    if (phase === 'failed') platform.frame();
    else play(platform, 60, 5500);
    assert.equal(run.status.get().kind, phase);
    assert.deepEqual(platform.input.map, {});
    run.restart(LEVEL);
    assert.deepEqual(platform.input.map, {});
    await settled(run);
    assert.deepEqual(platform.input.map, def.input);
    run.dispose();
    assert.deepEqual(platform.input.map, {});
  }
});

void test('a release, paired press and lost contact are logged and a pause cancels the held contact on the first resumed tick', async () => {
  const { host, platform } = rig();
  const input = {
    keys: { KeyF: 'L' },
    chords: {
      gapMs: 60,
      pairs: [['L', 'L', 'R']],
      release: [['L', 'R']],
      cancel: 'R',
    },
  } as const;
  const run = host.start(game([], { input }), LEVEL);
  await settled(run);
  platform.press('L', 1002);
  platform.press('R', 1005);
  platform.frame(1017);
  platform.input.pause();
  platform.frame(2000);
  run.resume();
  platform.frame(2040);
  assert.deepEqual(run.log().inputs, [
    [1, 'L'],
    [1, 'R'],
    [3, 'R'],
  ]);
  run.dispose();
});
