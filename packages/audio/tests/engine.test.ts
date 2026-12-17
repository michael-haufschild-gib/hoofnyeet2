import assert from 'node:assert/strict';
import test from 'node:test';
import { type BudgetCaps, createBudget, err, ok } from '@kiln/core';
import { AudioEngine } from '../src/index.ts';
import { busOf, FakeAudioContext, Page, voice } from './support/rig.ts';

const CAPS: BudgetCaps = {
  gpu: 1_000_000,
  imageCopies: 1_000_000,
  audio: 1_000_000,
  encodedAudio: 1_000_000,
};
const VOICES = { music: 1, sfx: 8, ui: 2 } as const;

/** A locked engine over a fake on a page clock at 1000 ms, with a 0.1 s kick decoded. */
async function engine() {
  const page = new Page(1000);
  const context = new FakeAudioContext({ page });
  const audio = new AudioEngine({
    createContext: () => context,
    budget: createBudget(CAPS),
    voices: VOICES,
  });
  const decoded = await audio.sounds.decode('kick', new Uint8Array(4800), {
    group: 'run',
    use: 'effect',
  });
  return { page, context, audio, decoded };
}

void test('an engine plays nothing while its device is locked or suspended, and plays once a gesture unlocks it, its decodes made before the gesture', async () => {
  const { page, context, audio, decoded } = await engine();
  assert.deepEqual([decoded.ok, audio.device.state], [true, 'locked']);
  assert.equal(audio.play(voice('a', 0)), 'silent');
  assert.equal(audio.music(voice('m', 0, { bus: 'music' })), 'silent');
  assert.equal(audio.reseek(voice('m', 0, { bus: 'music' })), 'silent');
  audio.ahead([voice('b', 0)]);
  assert.equal(context.started.length, 0);
  context.gesture(() => audio.device.unlock('pointerup'));
  await context.settle();
  page.frame(1200);
  assert.equal(audio.play(voice('a', 0.5)), 'scheduled');
  void audio.device.suspend();
  await context.settle();
  page.frame(2200);
  assert.deepEqual(
    [audio.play(voice('c', 0.2)), context.currentTime, context.live().length],
    ['silent', 0.2, 1],
  );
});

void test('engine.mute silences a bus absolutely, and cancel and stop reach the applier', async () => {
  const { context, audio } = await engine();
  context.gesture(() => audio.device.unlock('keydown'));
  await context.settle();
  audio.mute('sfx', 'muted');
  audio.play(voice('a', 0.5));
  audio.play(voice('b', 0));
  assert.equal(audio.cancel(), 1);
  audio.stop();
  const [later, now] = context.started;
  assert.deepEqual(
    [later?.stopAt, now?.stopAt, busOf(now).gain.value],
    [0, 0.005, 0],
  );
});

void test('dispose stops every voice, disconnects the graph and closes the device', async () => {
  const { context, audio } = await engine();
  context.gesture(() => audio.device.unlock('keydown'));
  await context.settle();
  audio.play(voice('a', 0));
  await audio.dispose();
  const [source] = context.started;
  assert.deepEqual(
    [audio.device.state, context.state, source?.stopAt, busOf(source).outputs],
    ['closed', 'closed', 0.005, []],
  );
});

void test('without Web Audio the engine is a closed device: every plan is silent, decodes fail as values and dispose resolves', async () => {
  const audio = new AudioEngine({
    createContext: () => null,
    budget: createBudget(CAPS),
    voices: VOICES,
  });
  assert.equal(audio.device.state, 'closed');
  assert.deepEqual(
    [
      audio.play(voice('a', 0)),
      audio.music(null),
      audio.reseek(voice('m', 0)),
      audio.cancel(),
    ],
    ['silent', 'silent', 'silent', 0],
  );
  audio.mute('music', 'muted');
  audio.stop();
  assert.deepEqual(
    await audio.sounds.decode('kick', new Uint8Array(4), {
      group: 'run',
      use: 'effect',
    }),
    err('kick: there is no audio context'),
  );
  assert.equal(await audio.dispose(), undefined);
  assert.deepEqual(await audio.latency, err('there is no audio context'));
});

void test('engine.latency measures the chain on an OfflineAudioContext, and resolves 0 where there is none (Node), leaving voices uncompensated', async () => {
  const { context, audio } = await engine();
  assert.deepEqual(await audio.latency, ok(0));
  context.gesture(() => audio.device.unlock('keydown'));
  await context.settle();
  audio.play(voice('a', 0.3));
  assert.equal(context.started[0]?.startAt, 0.3);
});
