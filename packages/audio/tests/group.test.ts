import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createBudget, DEVICE_BUDGETS } from '@kiln/core';
import { AudioEngine } from '../src/index.ts';
import { FakeAudioContext, Page, gainOf, voice } from './support/rig.ts';

async function stage(t: TestContext) {
  const page = new Page(1000);
  const context = new FakeAudioContext({ page, autoplay: 'allowed' });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.mobile),
    voices: { music: 1, sfx: 8, ui: 2 },
  });
  t.after(() => engine.dispose());
  await engine.sounds.decode('kick', new Uint8Array(48000), {
    group: 'run',
    use: 'effect',
  });
  await context.settle();
  return { engine, context, page };
}

void test('releasing a group cancels its future voice and fades its attack, leaving the track, ahead and shared event alone', async (t) => {
  const { engine, context, page } = await stage(t);
  const shared = voice('shared', 0);
  engine.play(shared);
  engine.music(voice('music', 0, { bus: 'music', loop: [0, 1] }));
  engine.ahead([voice('hoof', 0.3)]);
  const release = engine.playGroup([
    shared,
    voice('music', 0),
    voice('hoof', 0.3),
    voice('now', 0),
    voice('later', 0.8),
  ]);
  page.frame(1020);
  release();
  const end = 0.02 + 256 / context.sampleRate + 0.005;
  assert.deepEqual(
    context.started.map((s) => s.stopAt),
    [null, null, null, end, 0.02],
  );
  const [, , , early, late] = context.started;
  assert.deepEqual(late?.outputs, []);
  assert.deepEqual(
    gainOf(early)
      .gain.events.slice(-2)
      .map((e) => [e.value, e.time]),
    [
      [1, 0.02 + 256 / context.sampleRate],
      [0, end],
    ],
  );
  page.frame(1023);
  release();
  assert.equal(early?.stopAt, end);
  assert.equal(engine.play(voice('later', 0.2)), 'scheduled');
});

void test('a stale release cannot reach the exact same plans scheduled by a replacement after a global stop', async (t) => {
  const { engine, context, page } = await stage(t);
  const pair = [voice('now', 0), voice('later', 0.45)];
  const first = engine.playGroup(pair);
  engine.stop();
  page.frame(1018);
  const second = engine.playGroup(pair);
  first();
  assert.deepEqual(
    context.started.slice(-2).map((s) => s.stopAt),
    [null, null],
  );
  page.frame(1029);
  second();
  assert.deepEqual(
    context.started.slice(-2).map((s) => s.stopAt),
    [0.029 + 256 / context.sampleRate + 0.005, 0.029],
  );
});

void test('a group released while paused retires only its own sources before the menu wakes the graph', async (t) => {
  const { engine, context } = await stage(t);
  engine.play(voice('other', 0));
  const release = engine.playGroup([voice('now', 0), voice('later', 0.35)]);
  await engine.device.suspend();
  await context.settle();
  assert.equal(context.state, 'suspended');
  release();
  assert.deepEqual(
    context.started.map((s) => s.outputs.length),
    [1, 0, 0],
  );
  assert.deepEqual(
    context.started.map((s) => s.stopAt),
    [null, 0, 0],
  );
  await engine.device.resume();
  await context.settle();
  assert.equal(context.live().length, 1);
});

void test('releasing a cancelled group cannot cut the event that subsequently claimed its missing key', async (t) => {
  const { engine, context } = await stage(t);
  const pending = voice('same', 0.4);
  const release = engine.playGroup([pending]);
  engine.cancel();
  assert.equal(engine.play(pending), 'scheduled');
  release();
  assert.deepEqual(
    context.started.map((s) => s.stopAt),
    [0, null],
  );
});
