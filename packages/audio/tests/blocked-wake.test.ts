import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createAudioClock } from '../src/index.ts';
import {
  busOf,
  FakeGainNode,
  gainOf,
  playingTrackRig,
  us,
  voice,
} from './support/rig.ts';

async function blocked(t: TestContext) {
  const r = await playingTrackRig();
  const { audio, context, page } = r;
  t.after(() => audio.dispose());
  const trackClock = createAudioClock(audio.device, page);
  t.after(() => trackClock.dispose());
  trackClock.rebase(context.currentTime);
  const act = audio.playGroup([
    voice('strike', 0.02, { duck: 'hit' }),
    voice('missed', 0.08),
    voice('finale', 0.22),
  ]);
  audio.ahead([voice('obsolete', 0.09)]);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pause = audio.device.suspend();
  page.frame(1060);
  t.mock.timers.tick(40);
  await pause;
  t.mock.timers.reset();
  assert.deepEqual([context.state, context.live().length], ['suspended', 5]);
  void audio.device.resume();
  await context.settle();
  assert.equal(audio.device.state, 'suspended');
  const unlock = async () => {
    context.gesture(() => audio.device.unlock('pointerup'));
    await context.settle();
  };
  return { ...r, act, unlock, trackClock };
}

void test('a blocked wake after a stalled pause fade arms a rise after the limiter before activation', async (t) => {
  const { audio, context } = await playingTrackRig();
  t.after(() => audio.dispose());
  const master = busOf(context.started[0]).outputs[0]?.outputs[0];
  const output = master?.outputs[0]?.outputs[0]?.outputs[0];
  if (!(output instanceof FakeGainNode)) throw new Error('output missing');
  audio.ahead([]);
  assert.equal(audio.play(voice('frozen', 0.09)), 'scheduled');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pause = audio.device.suspend();
  // Two drain checks expire without a single rendered sample.
  t.mock.timers.tick(14);
  t.mock.timers.tick(14);
  assert.equal(context.suspendCalls, 1);
  await pause;
  t.mock.timers.reset();
  void audio.device.resume();
  await context.settle();
  audio.ahead([]);
  assert.equal(context.state, 'suspended');
  assert.deepEqual(context.live(), [context.started[0]]);
  assert.deepEqual(
    output.gain.events.map(({ type, value, time }) => [type, value, us(time)]),
    [
      ['set', 0, 20000],
      ['linear', 1, 25000],
    ],
  );
});

void test('the first silent tick retires frozen attacks and restores only a still-due group strike after unlock', async (t) => {
  const { audio, context, act, unlock } = await blocked(t);
  const [track] = context.started;
  const master = busOf(context.started[1]).outputs[0];
  if (!(master instanceof FakeGainNode)) throw new Error('master missing');
  assert.equal(master.gain.value, 0);
  audio.ahead([]);
  act.resume(0.125);
  audio.ahead([]);
  assert.deepEqual(
    context.live().map((s) => s === track),
    [true],
  );
  await unlock();
  assert.deepEqual(
    master.gain.events
      .slice(-2)
      .map(({ type, value, time }) => [
        type,
        value,
        us(time - context.currentTime),
      ]),
    [
      ['linear', 0, 5333],
      ['linear', 0.8, 10333],
    ],
  );
  act.resume(0.125);
  act.resume(0.13);
  assert.deepEqual(
    context.live().map((s) => [s.loop, us(s.startAt ?? -1)]),
    [
      [true, 0],
      [false, 135000],
    ],
  );
  act();
  assert.deepEqual(
    context.live().map((s) => s === track),
    [true],
  );
});

void test('a group begun during silent play can reclaim its future note once and release it without reviving expired or abandoned notes', async (t) => {
  const { audio, context, unlock } = await blocked(t);
  audio.ahead([]);
  const zero = context.currentTime;
  const act = audio.playGroup([
    voice('opening', zero),
    voice('passed', zero + 0.05),
    voice('due', zero + 0.2),
  ]);
  const gone = audio.playGroup([voice('abandoned', zero + 0.3)]);
  gone();
  act.resume(0.08);
  assert.equal(context.started.length, 5);
  await unlock();
  gone.resume(0.1);
  act.resume(0.1);
  act.resume(0.12);
  assert.deepEqual(
    context.started.slice(5).map((s) => us(s.startAt ?? -1)),
    [160000],
  );
  act();
  assert.equal(context.started[5]?.stopAt, zero);
});

void test('a held recording clock rebased to a continuing run exposes the new downbeat before the renderer wakes', async (t) => {
  const { audio, page, trackClock } = await blocked(t);
  audio.ahead([]);
  const origin = trackClock.device(0);
  page.frame(1560);
  const frozen = trackClock.now();
  trackClock.rebase(frozen + 0.5);
  assert.deepEqual(
    [trackClock.running, us(trackClock.device(0) - origin)],
    [false, -500000],
  );
});

for (const request of ['music', 'reseek'] as const) {
  void test(`a blocked ${request} removes the obsolete loop before unlock and the replacement fades in at the new offset`, async (t) => {
    const { audio, context, unlock } = await blocked(t);
    audio.ahead([]);
    const plan = voice(
      request === 'music' ? 'next' : 'm',
      context.currentTime,
      {
        bus: 'music',
        loop: [0, 0.1],
        offsetS: 0.03,
      },
    );
    assert.equal(audio[request](plan), 'silent');
    await unlock();
    assert.equal(context.live().length, 0);
    assert.equal(audio.music(plan), 'started');
    const [loop] = context.live();
    assert.deepEqual([loop?.loop, loop?.offset], [true, 0.03]);
    assert.deepEqual(
      gainOf(loop).gain.events.map((e) => [e.type, e.value]),
      [
        ['set', 0],
        ['linear', 1],
      ],
    );
  });
}
