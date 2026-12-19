import assert from 'node:assert/strict';
import test from 'node:test';
import { type BudgetCaps, createBudget, err, ok } from '@kiln/core';
import { AudioEngine } from '../src/index.ts';
import {
  busOf,
  FakeAudioContext,
  FakeGainNode,
  Page,
  voice,
} from './support/rig.ts';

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
  await audio.device.suspend();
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
  const [source] = context.started;
  const bus = busOf(source);
  await audio.dispose();
  assert.deepEqual(
    [
      audio.device.state,
      context.state,
      source?.stopAt,
      bus.outputs,
      source?.outputs,
      source?.onended,
    ],
    ['closed', 'closed', 0.005, [], [], null],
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

void test('pause holds the engine immediately but keeps the graph rendering until the master reaches zero', async (t) => {
  const { page, context, audio } = await engine();
  context.gesture(() => audio.device.unlock('keydown'));
  await context.settle();
  audio.play(voice('a', 0));
  page.frame(1020);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const master = busOf(context.started[0]).outputs[0];
  if (!(master instanceof FakeGainNode)) throw new Error('master missing');
  const pause = audio.device.suspend();
  assert.deepEqual(
    [audio.device.state, context.state, context.suspendCalls],
    ['suspended', 'running', 0],
  );
  assert.deepEqual(master.gain.events.at(-1), {
    type: 'linear',
    value: 0,
    time: 0.025,
    timeConstant: 0,
  });
  t.mock.timers.tick(40);
  await pause;
  assert.equal(context.state, 'suspended');
  let wake = Promise.resolve();
  context.gesture(() => {
    wake = audio.device.resume();
  });
  await wake;
  assert.equal(master.gain.value, 0.8);
});

void test('a menu wake after the master drains but before the suspend callback never lifts a silent kick', async (t) => {
  const { audio, page, context } = await engine();
  context.gesture(() => audio.device.unlock('pointerup'));
  await context.settle();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  audio.play(voice('kick', 0));
  page.frame(1010);
  const paused = audio.device.suspend();
  page.frame(1030);
  audio.stop();
  await audio.device.resume();
  await paused;
  assert.equal(context.suspendCalls, 0);
  assert.equal(context.state, 'running');
  assert.equal(context.live().length, 0);
  assert.deepEqual(context.started[0]?.outputs, []);
});
