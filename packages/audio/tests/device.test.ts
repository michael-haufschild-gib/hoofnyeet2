import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { GestureKind } from '@kiln/core';
import {
  type AudioDevice,
  type AudioState,
  createAudioClock,
  createAudioDevice,
  webAudioContext,
} from '../src/index.ts';
import { FakeAudioContext, Page, rig, running } from './support/rig.ts';

/** The states a device announces from now on. */
function watch(device: { on(fn: (s: AudioState) => void): () => void }) {
  const seen: AudioState[] = [];
  device.on((state) => seen.push(state));
  return seen;
}

/** The platform stops the context, then WebKit restarts it: the device's state after each. */
async function interruption(
  context: FakeAudioContext,
  device: AudioDevice<FakeAudioContext>,
): Promise<AudioState[]> {
  context.interrupt();
  await context.settle();
  const stopped = device.state;
  context.endInterruption();
  await context.settle();
  return [stopped, device.state];
}

void test('unlock calls the context resume() synchronously inside the gesture handler, so a gesture with user activation starts a locked device', async () => {
  const { context, device } = rig();
  const seen = watch(device);
  assert.equal(device.state, 'locked');
  context.gesture(() => {
    device.unlock('pointerup');
    assert.equal(context.resumeCalls, 1);
  });
  await context.settle();
  assert.equal(device.state, 'running');
  assert.equal(context.state, 'running');
  assert.deepEqual(seen, ['running']);
});

void test('unlock handed over unbound as a gesture listener, as InputPort.onGesture takes it, starts the device from inside the handler', async () => {
  const { context, device } = rig();
  const listeners: ((kind: GestureKind) => void)[] = [device.unlock];
  context.gesture(() => {
    for (const listener of listeners) listener('keydown');
    assert.equal(context.resumeCalls, 1);
  });
  await context.settle();
  assert.equal(device.state, 'running');
});

void test('a touch pointerdown carries no user activation: the device stays locked, and the pointerup after it starts the device', async () => {
  const { context, device } = rig();
  device.unlock('pointerdown');
  await context.settle();
  assert.equal(device.state, 'locked');
  assert.equal(context.resumeCalls, 1);
  context.gesture(() => device.unlock('pointerup'));
  await context.settle();
  assert.equal(device.state, 'running');
  assert.equal(device.failure, null);
});

void test('a resume the context refuses (WebKit NotAllowedError) leaves the device locked with the gesture and reason in failure, and the next gesture retries', async () => {
  const { context, device } = rig({ refusal: 'reject' });
  device.unlock('touchend');
  await context.settle();
  assert.equal(device.state, 'locked');
  assert.equal(device.failure, 'touchend: NotAllowedError: no user activation');
  context.gesture(() => device.unlock('click'));
  await context.settle();
  assert.equal(device.state, 'running');
  assert.equal(device.failure, null);
});

void test('suspend() reads suspended at once and a gesture leaves it paused; resume() in a gesture reaches running without passing through interrupted', async () => {
  const { context, device } = await running();
  const seen = watch(device);
  const suspended = device.suspend();
  assert.equal(device.state, 'suspended');
  await suspended;
  assert.equal(context.state, 'suspended');
  context.gesture(() => device.unlock('pointerdown'));
  await context.settle();
  assert.equal(device.state, 'suspended');
  assert.equal(context.resumeCalls, 1);
  context.gesture(() => void device.resume());
  assert.equal(device.state, 'suspended');
  await context.settle();
  assert.equal(device.state, 'running');
  assert.deepEqual(seen, ['suspended', 'running']);
});

void test('a resume() called right after suspend(), before the context has answered either, still ends running and never reads interrupted', async () => {
  const { context, device } = await running();
  const seen = watch(device);
  void device.suspend();
  context.gesture(() => void device.resume());
  await context.settle();
  assert.equal(device.state, 'running');
  assert.equal(context.state, 'running');
  assert.deepEqual(seen, ['suspended', 'running']);
});

void test('a resume() outside a gesture, right after suspend(), waits as suspended (never interrupted) whether the context keeps it pending or rejects it, until the next gesture unlock starts the device', async () => {
  for (const refusal of ['wait', 'reject'] as const) {
    const { context, device } = await running({ refusal });
    const seen = watch(device);
    void device.suspend();
    void device.resume();
    await context.settle();
    assert.equal(context.state, 'suspended', refusal);
    assert.equal(device.state, 'suspended', refusal);
    context.gesture(() => device.unlock('pointerdown'));
    await context.settle();
    assert.equal(device.state, 'running', refusal);
    assert.deepEqual(seen, ['suspended', 'running'], refusal);
  }
});

void test('a game resume() WebKit refuses on a touch pointerdown keeps the device suspended with the reason in failure, and the pointerup gesture after it reaches running, never reading interrupted', async () => {
  const { context, device } = await running({ refusal: 'reject' });
  const seen = watch(device);
  await device.suspend();
  void device.resume();
  device.unlock('pointerdown');
  await context.settle();
  assert.equal(device.state, 'suspended');
  assert.equal(
    device.failure,
    'pointerdown: NotAllowedError: no user activation',
  );
  context.gesture(() => device.unlock('pointerup'));
  await context.settle();
  assert.equal(device.state, 'running');
  assert.equal(device.failure, null);
  assert.deepEqual(seen, ['suspended', 'running']);
});

void test('a suspend() and an ungestured resume() made while an unlock is starting the context leave the device suspended, never running or interrupted, until a gesture', async () => {
  const { context, device } = rig();
  const seen = watch(device);
  context.gesture(() => device.unlock('pointerup'));
  await Promise.resolve();
  assert.equal(context.state, 'running');
  void device.suspend();
  void device.resume();
  await context.settle();
  assert.equal(context.state, 'suspended');
  assert.equal(device.state, 'suspended');
  assert.deepEqual(seen, ['suspended']);
  context.gesture(() => device.unlock('click'));
  await context.settle();
  assert.equal(device.state, 'running');
  assert.deepEqual(seen, ['suspended', 'running']);
});

void test('the platform stopping a running context makes the device interrupted; a gesture unlock starts it again, and so does WebKit ending the interruption', async () => {
  const { context, device } = await running();
  context.interrupt('suspended');
  await context.settle();
  assert.equal(device.state, 'interrupted');
  context.gesture(() => device.unlock('touchend'));
  await context.settle();
  assert.equal(device.state, 'running');
  assert.deepEqual(await interruption(context, device), [
    'interrupted',
    'running',
  ]);
});

void test('suspend() while the context is starting by itself ends with the context suspended, and the device never reads running', async () => {
  const page = new Page(0);
  const context = new FakeAudioContext({ page, autoplay: 'allowed' });
  const device = createAudioDevice(() => context);
  const seen = watch(device);
  await Promise.resolve();
  assert.equal(context.state, 'running');
  void device.suspend();
  await context.settle();
  assert.equal(context.suspendCalls, 1);
  assert.equal(context.state, 'suspended');
  assert.equal(device.state, 'suspended');
  assert.deepEqual(seen, ['suspended']);
});

void test('a context already running when the device is made (the page had a gesture before) starts the device running, and the platform stopping it makes the device interrupted, not locked', async () => {
  const page = new Page(0);
  const context = new FakeAudioContext({ page, autoplay: 'allowed' });
  await context.settle();
  const device = createAudioDevice(() => context);
  assert.equal(device.state, 'running');
  assert.deepEqual(await interruption(context, device), [
    'interrupted',
    'running',
  ]);
});

void test('close() reads closed at once and closes the context; no gesture, resume or platform event reopens it or is announced', async () => {
  const { context, device } = await running();
  const seen = watch(device);
  assert.equal(context.listening('statechange'), 1);
  const closing = device.close();
  assert.equal(device.state, 'closed');
  assert.equal(context.listening('statechange'), 0);
  await closing;
  assert.equal(context.state, 'closed');
  context.gesture(() => device.unlock('pointerup'));
  await device.resume();
  await device.suspend();
  await device.close();
  await context.settle();
  assert.equal(context.resumeCalls, 1);
  assert.equal(device.state, 'closed');
  assert.deepEqual(seen, ['closed']);
});

void test('a page without Web Audio gives a closed device with no context, and a createContext that throws gives one with the reason in failure', () => {
  const absent = createAudioDevice(webAudioContext);
  assert.equal(absent.state, 'closed');
  assert.equal(absent.context, null);
  assert.equal(absent.failure, null);
  const broken = createAudioDevice<FakeAudioContext>(() => {
    throw new DOMException('no output device', 'NotSupportedError');
  });
  assert.equal(broken.state, 'closed');
  assert.equal(broken.context, null);
  assert.equal(
    broken.failure,
    'createContext: NotSupportedError: no output device',
  );
  broken.unlock('click');
  assert.equal(broken.state, 'closed');
});

void test('on() announces each new state once, and its returned function ends the subscription at once', async () => {
  const { context, device } = rig();
  const seen: AudioState[] = [];
  const stop = device.on((state) => seen.push(state));
  context.gesture(() => device.unlock('pointerup'));
  context.gesture(() => device.unlock('click'));
  await context.settle();
  stop();
  await device.suspend();
  assert.deepEqual(seen, ['running']);
});

/** A running mixer with a controlled release, before the hardware buffer. */
async function fading(t: TestContext, baseLatency = 0.006, release = 0.008) {
  const page = new Page(0);
  const refusal = 'reject';
  const context = new FakeAudioContext({ page, baseLatency, refusal });
  const fades: boolean[] = [];
  function fade(quiet: boolean) {
    fades.push(quiet);
    return release;
  }
  const device = createAudioDevice(() => context, fade);
  context.gesture(() => device.unlock('keydown'));
  await context.settle();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  function resume() {
    let started = Promise.resolve();
    context.gesture(() => {
      started = device.resume();
    });
    return started;
  }
  const seen = watch(device);
  function resumed() {
    assert.equal(context.state, 'running');
    assert.deepEqual(seen, ['suspended', 'running']);
    assert.deepEqual(fades, [true, false]);
  }
  return { context, device, page, fades, resume, seen, resumed };
}

void test('pause freezes the clock at once, drains one release across pause and hide, then resumes in the key gesture', async (t) => {
  const { context, device, page, fades, resume, resumed } = await fading(t);
  const clock = createAudioClock(device, page);
  const paused = device.suspend();
  const hidden = device.suspend();
  context.gesture(() => device.unlock('keydown'));
  page.frame(13);
  t.mock.timers.tick(13);
  assert.equal(device.state, 'suspended');
  assert.deepEqual([clock.running, clock.now()], [false, 0]);
  assert.deepEqual([context.suspendCalls, context.resumeCalls], [0, 1]);
  assert.deepEqual(fades, [true]);
  page.frame(14);
  t.mock.timers.tick(1);
  await Promise.all([paused, hidden]);
  await device.suspend();
  assert.deepEqual([context.suspendCalls, context.state], [1, 'suspended']);
  const wake = resume();
  assert.deepEqual([context.resumeCalls, device.state], [2, 'suspended']);
  await wake;
  resumed();
  assert.equal(clock.now(), 0);
  clock.dispose();
});

void test('a same-turn menu wake cancels the pending suspend and repeated wakes restore output only once', async (t) => {
  const { context, device, resume, resumed } = await fading(t);
  const paused = device.suspend();
  await Promise.all([paused, resume(), resume()]);
  t.mock.timers.tick(1000);
  assert.equal(context.suspendCalls, 0);
  resumed();
});

void test('a hide overtaking a wake keeps the mixer quiet across a refused resume until the next gesture', async (t) => {
  const { page, context, device, fades, resume, seen, resumed } = await fading(
    t,
    0.15,
  );
  const first = device.suspend();
  const wake = resume();
  const hidden = device.suspend();
  await Promise.all([first, wake]);
  page.frame(28);
  t.mock.timers.tick(28);
  await hidden;
  await device.resume();
  assert.deepEqual([seen, fades], [['suspended'], [true]]);
  assert.equal(context.state, 'suspended');
  context.gesture(() => device.unlock('pointerup'));
  t.mock.timers.reset();
  await context.settle();
  assert.equal(context.suspendCalls, 1);
  resumed();
});

void test('an activation just after the fade timer fires retries the refused resume even before the suspend is acknowledged', async (t) => {
  const { page, context, device, resumed } = await fading(t, 0);
  const paused = device.suspend();
  page.frame(11);
  t.mock.timers.tick(11);
  assert.equal(context.suspendCalls, 1);
  void device.resume();
  context.gesture(() => device.unlock('touchend'));
  await paused;
  t.mock.timers.reset();
  await context.settle();
  resumed();
});

void test('closing during a pause drains its one release without reopening the mixer or suspending', async (t) => {
  const { page, context, device, fades, seen } = await fading(t);
  const paused = device.suspend();
  const closing = device.close();
  await Promise.resolve();
  assert.deepEqual([device.state, context.state], ['closed', 'running']);
  page.frame(14);
  t.mock.timers.tick(14);
  await Promise.all([closing, paused]);
  assert.equal(context.state, 'closed');
  t.mock.timers.tick(1000);
  assert.deepEqual(seen, ['suspended', 'closed']);
  assert.deepEqual([fades, context.suspendCalls], [[true], 0]);
});

void test('a mixer with no active release suspends the context immediately and has nothing to fade back in', async (t) => {
  const { context, device, fades, resume } = await fading(t, 0.1, 0);
  const paused = device.suspend();
  assert.equal(context.suspendCalls, 1);
  await paused;
  await resume();
  assert.deepEqual([context.state, fades], ['running', [true]]);
});
