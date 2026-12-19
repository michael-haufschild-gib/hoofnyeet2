import assert from 'node:assert/strict';
import test from 'node:test';
import {
  duckOf,
  FakeAudioBuffer,
  type FakeGainNode,
  mixing,
  voice,
} from './support/rig.ts';

/** A rig with a 0.1 s kick decoded, its context at 0.5 s. */
async function ducking(caps?: Parameters<typeof mixing>[0]) {
  const r = await mixing(caps);
  r.buffers.set('kick', new FakeAudioBuffer(1, 4800, 48_000));
  r.page.frame(1500);
  return { ...r, duck: duckOf(r.mixer) };
}

/** The duck gain's automation as [level, ms, time constant], every call a setTargetAtTime. */
function curve(duck: FakeGainNode): [number, number, number][] {
  return duck.gain.events.map((event) => {
    if (event.type !== 'target')
      throw new Error(`the duck gain got a ${event.type} call`);
    return [event.value, Math.round(event.time * 1000), event.timeConstant];
  });
}

void test('of two ahead voices ducking at 0.6 and 0.7 s, dropping the first before it starts leaves the second its whole duck', async () => {
  const { page, applier, duck } = await ducking();
  const second = voice('arrive#2', 0.7, { cue: 'arrive', duck: 'big' });
  applier.ahead([
    voice('arrive#1', 0.6, { cue: 'arrive', duck: 'big' }),
    second,
  ]);
  assert.deepEqual(curve(duck), [
    [1, 500, 0.14],
    [0.4, 600, 0.02],
    [1, 880, 0.14],
  ]);
  page.frame(1550);
  applier.ahead([second]);
  assert.deepEqual(curve(duck), [
    [1, 500, 0.14],
    [1, 550, 0.14],
    [0.4, 700, 0.02],
    [1, 880, 0.14],
  ]);
});

void test('cancelling a hit voice scheduled inside a sounding big duck leaves the big release at 0.68 s, so a shallower duck never cuts a deeper one short', async () => {
  const { page, applier, duck } = await ducking();
  applier.play(voice('boom', 0.5, { duck: 'big' }));
  applier.play(voice('hit', 0.55, { duck: 'hit' }));
  assert.deepEqual(curve(duck), [
    [0.4, 500, 0.02],
    [1, 680, 0.14],
  ]);
  page.frame(1520);
  assert.equal(applier.cancel(), 1);
  assert.deepEqual(curve(duck), [
    [0.4, 500, 0.02],
    [0.4, 520, 0.02],
    [1, 680, 0.14],
  ]);
});

void test('a hit tap answered at 0.5 s dips the music at once though a big duck is scheduled for 0.6 s, which then goes deeper', async () => {
  const { applier, duck } = await ducking();
  applier.play(voice('later', 0.6, { duck: 'big' }));
  assert.equal(applier.play(voice('tap', 0.45, { duck: 'hit' })), 'started');
  assert.deepEqual(curve(duck), [
    [0.7, 500, 0.02],
    [0.4, 600, 0.02],
    [1, 780, 0.14],
  ]);
});

void test("a tap's hit duck leaves a hit duck scheduled for 0.6 s whole, holding the music at 0.7 until 0.72 s", async () => {
  const { applier, duck } = await ducking();
  applier.play(voice('soon', 0.6, { duck: 'hit' }));
  applier.play(voice('tap', 0.45, { duck: 'hit' }));
  assert.deepEqual(curve(duck), [
    [0.7, 500, 0.02],
    [1, 720, 0.1],
  ]);
});

void test("stealing a ducking voice before it starts takes back its duck alone and leaves another scheduled voice's duck", async () => {
  const { context, applier, duck } = await ducking({ music: 1, sfx: 2, ui: 1 });
  applier.play(voice('low', 0.6, { cue: 'low', priority: 0, duck: 'big' }));
  applier.play(voice('high', 0.7, { cue: 'high', priority: 2, duck: 'hit' }));
  assert.deepEqual(curve(duck), [
    [1, 500, 0.14],
    [0.4, 600, 0.02],
    [0.7, 780, 0.14],
    [1, 820, 0.1],
  ]);
  assert.equal(applier.play(voice('new', 0.5, { priority: 1 })), 'started');
  assert.equal(context.started[0]?.stopAt, 0.5);
  assert.deepEqual(curve(duck), [
    [1, 500, 0.14],
    [0.7, 700, 0.02],
    [1, 820, 0.1],
  ]);
});

void test('a duck that has begun holds on after its voice ends, and stop (Again) lets the music back at once', async () => {
  const { page, context, applier, duck } = await ducking();
  applier.play(voice('boom', 0.5, { duck: 'big' }));
  page.frame(1650);
  assert.equal(context.finish(), 1);
  applier.play(voice('hit', 0.7, { duck: 'hit' }));
  assert.deepEqual(curve(duck), [
    [0.4, 500, 0.02],
    [0.4, 650, 0.02],
    [1, 680, 0.14],
    [0.7, 700, 0.02],
    [1, 820, 0.1],
  ]);
  applier.stop();
  assert.deepEqual(curve(duck), [
    [0.4, 500, 0.02],
    [1, 650, 0.14],
  ]);
});

void test('a muted blast cannot extend a live hit duck or join the first hit after unmute', async () => {
  const { page, mixer, applier, duck } = await ducking();
  applier.play(voice('heard', 0.5, { duck: 'hit' }));
  page.frame(1520);
  mixer.mute('sfx', 'muted');
  page.frame(1550);
  applier.play(voice('silent', 0.55, { duck: 'big' }));
  assert.deepEqual(curve(duck), [
    [0.7, 500, 0.02],
    [1, 620, 0.1],
  ]);
  page.frame(1560);
  mixer.mute('sfx', 'audible');
  applier.play(voice('follow', 0.56, { duck: 'hit' }));
  assert.deepEqual(curve(duck), [
    [0.7, 500, 0.02],
    [0.7, 560, 0.02],
    [1, 680, 0.1],
  ]);
});

void test('a scheduled voice follows its own bus until its attack and keeps that decision through later mute changes', async () => {
  const { page, mixer, applier, duck } = await ducking();
  applier.ahead([
    voice('silent', 0.6, { duck: 'big' }),
    voice('menu', 0.62, { bus: 'ui', duck: 'hit' }),
    voice('heard', 0.7, { duck: 'big' }),
  ]);
  page.frame(1550);
  mixer.mute('sfx', 'muted');
  assert.deepEqual(curve(duck).slice(-2), [
    [0.7, 620, 0.02],
    [1, 740, 0.1],
  ]);
  page.frame(1650);
  mixer.mute('sfx', 'audible');
  assert.deepEqual(curve(duck).slice(-3), [
    [0.7, 650, 0.02],
    [0.4, 700, 0.02],
    [1, 880, 0.14],
  ]);
  page.frame(1720);
  mixer.mute('sfx', 'muted');
  assert.deepEqual(curve(duck).at(-1), [1, 880, 0.14]);
});
