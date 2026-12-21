import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { type Signal, signal } from '@kiln/core';
import { createAudioClock } from '../src/index.ts';
import {
  audioEngineRig,
  busOf,
  FakeGainNode,
  us,
  voice,
} from './support/rig.ts';

async function song(
  t: TestContext,
  permission: Signal<boolean>,
  beforeUnlock?: () => void,
) {
  const rig = await audioEngineRig(permission);
  const { audio, context, page } = rig;
  t.after(() => audio.dispose());
  beforeUnlock?.();
  context.gesture(() => audio.device.unlock('touchend'));
  await context.settle();
  assert.equal(
    audio.music(voice('track', 0, { bus: 'music', loop: [0, 0.1] })),
    'started',
  );
  const music = busOf(context.started[0]);
  const master = music.outputs[0]?.outputs[0];
  const output = master?.outputs[0]?.outputs[0]?.outputs[0];
  if (!(master instanceof FakeGainNode) || !(output instanceof FakeGainNode))
    throw new Error('missing master or output after limiter');
  assert.deepEqual(output.outputs, [context.destination]);
  page.frame(1020);
  return { ...rig, music, master, output };
}

function changes(node: FakeGainNode) {
  return node.gain.events.map(({ type, value, time }) => [
    type,
    value,
    us(time),
  ]);
}

void test('permissions changing before the first gesture leave no stale rise when the title finally starts', async (t) => {
  const permission = signal(true);
  const { output, context } = await song(t, permission, () => {
    permission.set(false);
    permission.set(true);
    permission.set(false);
  });
  assert.deepEqual(changes(output), [['set', 0, 0]]);
  assert.deepEqual([context.resumeCalls, context.live().length], [1, 1]);
});

void test('denied output keeps the first unlocked song, hit and menu sound silent while their clock and bus preferences stay live', async (t) => {
  const permission = signal(false);
  const { context, audio, page, master, output, music } = await song(
    t,
    permission,
  );
  const clock = createAudioClock(audio.device, page);
  t.after(() => clock.dispose());
  clock.rebase(0);
  assert.equal(audio.play(voice('kick', 0.02)), 'started');
  assert.equal(audio.play(voice('tap', 0.02, { bus: 'ui' })), 'started');
  const sfx = busOf(context.started[1]);
  const ui = busOf(context.started[2]);
  assert.deepEqual([sfx.outputs, ui.outputs], [[master], [master]]);
  assert.deepEqual([output.gain.value, changes(output)], [0, []]);
  audio.mute('music', 'muted');
  audio.mute('ui', 'muted');
  page.frame(1040);
  permission.set(true);
  assert.deepEqual(changes(output), [
    ['set', 0, 40000],
    ['linear', 0, 45333],
    ['linear', 1, 50333],
  ]);
  page.frame(1060);
  assert.deepEqual(
    [music.gain.value, sfx.gain.value, ui.gain.value],
    [0, 0.65, 0],
  );
  assert.deepEqual(
    [us(clock.now()), context.resumeCalls, context.suspendCalls],
    [40000, 1, 0],
  );
  assert.deepEqual(
    context.started.map((v) => v.stopAt),
    [null, null, null],
  );
  assert.deepEqual(master.gain.events, []);
});

void test('live permission reversals hold the current output through two render blocks then fade for 5 ms without restarting the song', async (t) => {
  const permission = signal(true);
  const { page, context, output } = await song(t, permission);
  permission.set(false);
  assert.deepEqual(changes(output), [
    ['set', 1, 20000],
    ['linear', 1, 25333],
    ['linear', 0, 30333],
  ]);
  // The fake records targets. Supply the value read halfway through the release.
  page.frame(1020 + 256000 / context.sampleRate + 2.5);
  output.gain.value = 0.5;
  permission.set(true);
  assert.deepEqual(changes(output).slice(2), [
    ['set', 0.5, 27833],
    ['linear', 0.5, 33167],
    ['linear', 1, 38167],
  ]);
  assert.deepEqual(
    context.started.map((s) => s.startAt),
    [0],
  );
});

void test('an interruption during output release seals the frozen tail and only a fresh grant arms a rise', async (t) => {
  const permission = signal(true);
  const { context, output, audio, page } = await song(t, permission);
  permission.set(false);
  context.interrupt();
  await context.settle();
  assert.deepEqual(changes(output), [['set', 0, 20000]]);
  context.endInterruption();
  await context.settle();
  assert.deepEqual([audio.device.state, output.gain.value], ['running', 0]);
  page.frame(1050);
  context.interrupt();
  await context.settle();
  permission.set(true);
  assert.deepEqual(changes(output).slice(1), [
    ['set', 0, 50000],
    ['linear', 1, 55000],
  ]);
  permission.set(false);
  context.endInterruption();
  await context.settle();
  assert.deepEqual(changes(output).slice(1), [['set', 0, 50000]]);
  assert.equal(context.live().length, 1);
});

void test('a blocked pause wake and deferred gesture cannot lift denied output or erase a bus mute', async (t) => {
  const permission = signal(true);
  const { page, audio, context, output, music } = await song(t, permission);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pause = audio.device.suspend();
  permission.set(false);
  const release = changes(output).at(-1);
  page.frame(1060);
  t.mock.timers.tick(40);
  await pause;
  t.mock.timers.reset();
  assert.deepEqual(release, ['linear', 0, 30333]);
  void audio.device.resume();
  await context.settle();
  audio.ahead([]);
  audio.mute('music', 'muted');
  assert.equal(audio.device.state, 'suspended');
  context.gesture(() => audio.device.unlock('touchend'));
  await context.settle();
  assert.deepEqual(
    [audio.device.state, output.gain.value, music.gain.value],
    ['running', 0, 0],
  );
  permission.set(true);
  assert.deepEqual([output.gain.value, music.gain.value], [1, 0]);
});

void test('a renderer two blocks ahead of its resume receipt retires old hits without restarting the interrupted song’s output ramp', async (t) => {
  const { context, audio, output, page } = await song(t, signal(true));
  audio.ahead([voice('obsolete', 0.09)]);
  context.interrupt('suspended');
  await context.settle();
  await audio.device.suspend();
  const frozen = context.currentTime;
  const rise = [
    ['set', 0, 20000],
    ['linear', 1, 25000],
  ];
  assert.deepEqual(changes(output), rise);
  context.gesture(() => void audio.device.resume());
  // Chromium advances currentTime before state and the resume promise.
  const advanced = frozen + 256 / context.sampleRate;
  const render = t.mock.getter(context, 'currentTime', () => advanced);
  assert.equal(context.state, 'suspended');
  assert.equal(audio.device.resumePending, true);
  audio.ahead([]);
  audio.ahead([]);
  assert.deepEqual(
    context.started.map((s) => s.stopAt),
    [null, advanced],
  );
  assert.deepEqual(changes(output), rise);
  render.mock.restore();
  await context.settle();
  assert.equal(audio.device.state, 'running');
  page.frame(1100);
  context.interrupt();
  await context.settle();
  assert.deepEqual(changes(output).slice(2), [
    ['set', 0, 100000],
    ['linear', 1, 105000],
  ]);
});

void test('a release frozen partway through a pause cannot escape at wake while the output remains denied', async (t) => {
  const permission = signal(true);
  const { page, audio, context, output } = await song(t, permission);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pause = audio.device.suspend();
  page.frame(1030);
  permission.set(false);
  page.frame(1034);
  t.mock.timers.tick(14);
  await pause;
  t.mock.timers.reset();
  assert.equal(context.state, 'suspended');
  context.gesture(() => void audio.device.resume());
  await context.settle();
  assert.equal(audio.device.state, 'running');
  assert.deepEqual(changes(output).at(-1), ['set', 0, 34000]);
});

void test('two engines sharing permission withdraw independently before teardown finishes', async (t) => {
  const permission = signal(false);
  const first = await song(t, permission);
  const second = await song(t, permission);
  const closing = first.audio.dispose();
  permission.set(true);
  assert.deepEqual([first.output.gain.value, second.output.gain.value], [0, 1]);
  await closing;
  assert.deepEqual(first.output.outputs, []);
  await second.context.close();
  await second.context.settle();
  permission.set(false);
  assert.deepEqual(changes(first.output), []);
  assert.equal(changes(second.output).length, 3);
});
