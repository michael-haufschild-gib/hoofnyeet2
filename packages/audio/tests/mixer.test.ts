import assert from 'node:assert/strict';
import test from 'node:test';
import type { MixNode } from '../src/index.ts';
import {
  duckOf,
  FakeAudioBuffer,
  FakeAudioNode,
  FakeCompressorNode,
  FakeGainNode,
  FakeWaveShaperNode,
  mixing,
  voice,
} from './support/rig.ts';

/** The fake node behind a mixer input. */
function fake(node: MixNode): FakeAudioNode {
  if (!(node instanceof FakeAudioNode)) throw new Error('not a fake node');
  return node;
}

/** A bus input, as the gain node it is. */
function busGain(node: FakeAudioNode): FakeGainNode {
  if (!(node instanceof FakeGainNode)) throw new Error('not a gain node');
  return node;
}

/** The first node `node` feeds, as a gain node. */
function nextGain(node: FakeAudioNode): FakeGainNode {
  const next = node.outputs[0];
  if (!(next instanceof FakeGainNode))
    throw new Error('not followed by a gain');
  return next;
}

void test('the mixer feeds sfx and ui into a master at 0.8, the music through its duck, then a compressor and a 4096-point tanh limiter into the destination', async () => {
  const { context, mixer } = await mixing();
  const sfx = fake(mixer.input('sfx'));
  const ui = fake(mixer.input('ui'));
  const music = fake(mixer.input('music'));
  const master = nextGain(sfx);
  const duck = nextGain(music);
  assert.equal(master.channelCountMode, 'explicit');
  assert.equal(busGain(sfx).channelCountMode, 'max');
  assert.deepEqual(
    [nextGain(ui), nextGain(duck), master.gain.value, duck.gain.value],
    [master, master, 0.8, 1],
  );
  assert.deepEqual(
    [busGain(sfx).gain.value, busGain(music).gain.value],
    [0.65, 0.5],
  );
  const compressor = master.outputs[0];
  if (!(compressor instanceof FakeCompressorNode))
    throw new Error('no compressor');
  assert.deepEqual(
    [
      compressor.threshold.value,
      compressor.knee.value,
      compressor.ratio.value,
      compressor.attack.value,
      compressor.release.value,
    ],
    [-8, 5, 20, 0.003, 0.12],
  );
  const limiter = compressor.outputs[0];
  if (!(limiter instanceof FakeWaveShaperNode)) throw new Error('no limiter');
  const output = nextGain(limiter);
  assert.deepEqual([output.gain.value, output.gain.events], [1, []]);
  const curve = limiter.curve ?? new Float32Array(0);
  assert.deepEqual(
    [curve.length, curve[0], curve[4095], limiter.oversample, output.outputs],
    [
      4096,
      Math.fround(-0.87 * Math.tanh(1.2)),
      Math.fround(0.87 * Math.tanh(1.2)),
      '2x',
      [context.destination],
    ],
  );
});

void test('a muted bus is exactly 0 and a duck moves only the duck gain, so the duck never brings muted music back and unmuting leaves the duck running', async () => {
  const { page, mixer } = await mixing();
  const bus = busGain(fake(mixer.input('music')));
  const duck = nextGain(bus);
  mixer.mute('music', 'muted');
  assert.deepEqual(bus.gain.events, [
    { type: 'set', value: 0, time: 0, timeConstant: 0 },
  ]);
  page.frame(1100);
  mixer.duck([{ kind: 'big', atS: 0.1 }]);
  assert.deepEqual(bus.gain.events, [
    { type: 'set', value: 0, time: 0, timeConstant: 0 },
  ]);
  assert.deepEqual(duck.gain.events, [
    { type: 'target', value: 0.4, time: 0.1, timeConstant: 0.02 },
    { type: 'target', value: 1, time: 0.28, timeConstant: 0.14 },
  ]);
  page.frame(1150);
  mixer.mute('music', 'audible');
  assert.deepEqual(bus.gain.events, [
    { type: 'set', value: 0, time: 0, timeConstant: 0 },
    { type: 'set', value: 0, time: 0.15, timeConstant: 0 },
    { type: 'linear', value: 0.5, time: 0.155, timeConstant: 0 },
  ]);
  assert.equal(duck.gain.events.length, 2);
  mixer.mute('sfx', 'muted');
  const sfx = busGain(fake(mixer.input('sfx')));
  assert.deepEqual([sfx.gain.value, bus.gain.value], [0, 0.5]);
});

void test('where a hit duck overlaps a big one the big depth holds, then the hit holds 0.7 until its own hold ends and lets the music back with its own release', async () => {
  const { mixer } = await mixing();
  mixer.duck([
    { kind: 'big', atS: 1 },
    { kind: 'hit', atS: 1.1 },
    { kind: 'hit', atS: 1.2 },
  ]);
  assert.deepEqual(duckOf(mixer).gain.events, [
    { type: 'target', value: 1, time: 0, timeConstant: 0.14 },
    { type: 'target', value: 0.4, time: 1, timeConstant: 0.02 },
    { type: 'target', value: 0.7, time: 1 + 0.18, timeConstant: 0.14 },
    { type: 'target', value: 1, time: 1.2 + 0.12, timeConstant: 0.1 },
  ]);
});

void test('Mixer.duck keeps what was scheduled before now and sets the duck from now: a duck left out is let go at once, and one holding now is held from now', async () => {
  const { page, mixer } = await mixing();
  const duck = duckOf(mixer);
  mixer.duck([{ kind: 'big', atS: 0 }]);
  page.frame(1100);
  mixer.duck([{ kind: 'big', atS: 0 }]);
  assert.deepEqual(duck.gain.events, [
    { type: 'target', value: 0.4, time: 0, timeConstant: 0.02 },
    { type: 'target', value: 0.4, time: 0.1, timeConstant: 0.02 },
    { type: 'target', value: 1, time: 0.18, timeConstant: 0.14 },
  ]);
  mixer.duck([]);
  assert.deepEqual(duck.gain.events.slice(1), [
    { type: 'target', value: 1, time: 0.1, timeConstant: 0.14 },
  ]);
});

void test('a ducking voice dips the music at its own start, and cancelling it before it starts takes the duck back', async () => {
  const { context, mixer, applier, buffers } = await mixing();
  buffers.set('kick', new FakeAudioBuffer(1, 4800, 48_000));
  const duck = duckOf(mixer);
  applier.play(voice('boom', 0.4, { duck: 'big' }));
  assert.deepEqual(duck.gain.events, [
    { type: 'target', value: 1, time: 0, timeConstant: 0.14 },
    { type: 'target', value: 0.4, time: 0.4, timeConstant: 0.02 },
    { type: 'target', value: 1, time: 0.4 + 0.18, timeConstant: 0.14 },
  ]);
  applier.cancel();
  assert.deepEqual(duck.gain.events, [
    { type: 'target', value: 1, time: 0, timeConstant: 0.14 },
  ]);
  assert.equal(context.started[0]?.stopAt, 0);
});

void test('Mixer.dispose disconnects every node of the graph, buses and master chain alike, from what it fed', async () => {
  const { mixer } = await mixing();
  const sfx = fake(mixer.input('sfx'));
  const master = nextGain(sfx);
  mixer.dispose();
  assert.deepEqual([sfx.outputs, master.outputs], [[], []]);
});

void test('muting mid-kick ramps only the effects bus from its live level to zero over 5 ms', async () => {
  const { mixer, applier, buffers, page } = await mixing();
  buffers.set('kick', new FakeAudioBuffer(1, 48000, 48000));
  applier.play(voice('hit', 0));
  page.frame(1100);
  mixer.mute('sfx', 'muted');
  const sfx = busGain(fake(mixer.input('sfx')));
  assert.deepEqual(sfx.gain.events, [
    { type: 'set', value: 0.65, time: 0.1, timeConstant: 0 },
    { type: 'linear', value: 0, time: 0.1 + 0.005, timeConstant: 0 },
  ]);
  assert.deepEqual(nextGain(sfx).gain.events, []);
});

void test('the device releases after the last kick is stolen, drains its chain and wakes from silence without changing mute', async () => {
  const { mixer, applier, buffers, page } = await mixing();
  mixer.latencyS = 0.009;
  assert.equal(mixer.fadeDevice(true), 0);
  mixer.mute('music', 'muted');
  buffers.set('kick', new FakeAudioBuffer(1, 48000, 48000));
  applier.play(voice('hit', 0));
  page.frame(1100);
  applier.stop();
  const master = nextGain(fake(mixer.input('sfx')));
  assert.equal(mixer.fadeDevice(true), 0.005 + 0.009);
  page.frame(1200);
  assert.equal(mixer.fadeDevice(false), 0);
  assert.deepEqual(master.gain.events, [
    { type: 'set', value: 0.8, time: 0.1, timeConstant: 0 },
    { type: 'linear', value: 0, time: 0.1 + 0.005, timeConstant: 0 },
    { type: 'linear', value: 0, time: 0.1 + 0.005 + 0.009, timeConstant: 0 },
    { type: 'set', value: 0, time: 0.2, timeConstant: 0 },
    { type: 'linear', value: 0.8, time: 0.2 + 0.005, timeConstant: 0 },
  ]);
  assert.equal(busGain(fake(mixer.input('music'))).gain.value, 0);
});

void test('a menu wake during the limiter tail holds the master until retiring voices reach zero', async () => {
  const { mixer, applier, buffers, page } = await mixing();
  mixer.latencyS = 416 / 48000;
  buffers.set('kick', new FakeAudioBuffer(1, 48000, 48000));
  applier.play(voice('hit', 0));
  const master = nextGain(fake(mixer.input('sfx')));
  page.frame(1100);
  mixer.fadeDevice(true);
  page.frame(1108);
  assert.equal(mixer.drained, false);
  applier.stop('pause');
  mixer.fadeDevice(false);
  const end = 0.108 + 0.005;
  assert.deepEqual(master.gain.events.slice(-3), [
    { type: 'set', value: 0, time: 0.108, timeConstant: 0 },
    { type: 'linear', value: 0, time: end, timeConstant: 0 },
    { type: 'linear', value: 0.8, time: end + 0.005, timeConstant: 0 },
  ]);
  page.frame(1140);
  assert.equal(mixer.drained, false);
});

for (const frames of [296, 416]) {
  void test(`retiring a frozen mix keeps its last ${frames} frames silent through a permission change before the 5 ms rise`, async () => {
    const { mixer, context, page, buffers, applier } = await mixing();
    mixer.latencyS = frames / context.sampleRate;
    buffers.set('kick', new FakeAudioBuffer(1, 48000, 48000));
    assert.equal(applier.play(voice('hit', 0)), 'started');
    page.frame(1100);
    context.interrupt('suspended');
    const frozen = context.currentTime;
    const master = nextGain(fake(mixer.input('sfx')));
    const limiter = master.outputs[0]?.outputs[0];
    if (!limiter) assert.fail('missing limiter');
    const output = nextGain(limiter);
    const events = () =>
      output.gain.events.map(({ type, value, time }) => [
        type,
        value,
        Math.round((time - frozen) * context.sampleRate),
      ]);
    mixer.recoverOutput();
    applier.stop('silent');
    mixer.recoverOutput('retired');
    const rise = [
      ['set', 0, 0],
      ['set', 0, frames],
      ['linear', 1, frames + 240],
    ];
    assert.deepEqual(events(), rise);
    mixer.allowOutput(false, false);
    assert.deepEqual(events(), [['set', 0, 0]]);
    mixer.allowOutput(true, true);
    assert.deepEqual(events(), rise);
  });
}
