import assert from 'node:assert/strict';
import test from 'node:test';
import { FakeAudioContext, Page, us } from './support/rig.ts';

/** A fake on a page clock at 1000 ms, started by an activating gesture. */
async function started(outputLatency = 0.2) {
  const page = new Page(1000);
  const context = new FakeAudioContext({ page, outputLatency });
  context.gesture(() => void context.resume());
  await context.settle();
  return { page, context };
}

void test('the fake latency model: a live timestamp is contextTime = currentTime − outputLatency at the page clock, and the {0, 0} and none modes give nothing to use', async () => {
  const { page, context } = await started(0.2);
  page.frame(page.ms + 1000);
  assert.equal(us(context.currentTime), 1_000_000);
  const live = context.getOutputTimestamp?.();
  assert.equal(us(live?.contextTime ?? 0), 800_000);
  assert.equal(live?.performanceTime, 2000);
  context.timestampLagMs = 30;
  const late = context.getOutputTimestamp?.();
  assert.equal(us(late?.contextTime ?? 0), 770_000);
  assert.equal(late?.performanceTime, 1970);
  context.timestamps = 'zero';
  assert.deepEqual(context.getOutputTimestamp?.(), {
    contextTime: 0,
    performanceTime: 0,
  });
  context.timestamps = 'zero-context-time';
  assert.deepEqual(context.getOutputTimestamp?.(), {
    contextTime: 0,
    performanceTime: 1970,
  });
  context.timestamps = 'zero-performance-time';
  const half = context.getOutputTimestamp?.();
  assert.equal(us(half?.contextTime ?? 0), 770_000);
  assert.equal(half?.performanceTime, 0);
  context.timestamps = 'none';
  assert.equal(context.getOutputTimestamp, undefined);
});

void test('the fake starts only on a resume() made synchronously inside gesture(): one made after an await in the handler waits, as autoplay rules make it', async () => {
  const page = new Page(0);
  const context = new FakeAudioContext({ page });
  let late: Promise<void> = Promise.resolve();
  context.gesture(() => {
    late = Promise.resolve().then(() => context.resume());
  });
  await context.settle();
  assert.equal(context.state, 'suspended');
  context.gesture(() => void context.resume());
  await late;
  assert.equal(context.state, 'running');
});

void test('the fake settles a resume() before its statechange, and currentTime stands still while it is suspended or interrupted', async () => {
  const page = new Page(0);
  const context = new FakeAudioContext({ page });
  const order: string[] = [];
  context.addEventListener('statechange', () => order.push(context.state));
  context.gesture(
    () => void context.resume().then(() => order.push('resolved')),
  );
  await context.settle();
  assert.deepEqual(order, ['resolved', 'running']);
  page.frame(500);
  await context.suspend();
  page.frame(1500);
  assert.equal(us(context.currentTime), 500_000);
  context.gesture(() => void context.resume());
  await context.settle();
  page.frame(1750);
  context.interrupt();
  await context.settle();
  page.frame(2750);
  assert.equal(us(context.currentTime), 750_000);
  context.endInterruption();
  await context.settle();
  assert.deepEqual(order, [
    'resolved',
    'running',
    'suspended',
    'running',
    'interrupted',
    'running',
  ]);
});

void test('a resume() of a running fake outside gesture() resolves at once in either refusal mode and announces nothing, but one made after suspend() waits for a gesture', async () => {
  for (const [refusal, answer] of [
    ['wait', 'pending'],
    ['reject', 'NotAllowedError'],
  ] as const) {
    const page = new Page(0);
    const context = new FakeAudioContext({ page, refusal });
    context.gesture(() => void context.resume());
    await context.settle();
    const changes: AudioContextState[] = [];
    context.addEventListener('statechange', () => changes.push(context.state));
    const answered = context.resume().then(() => 'resolved');
    const waited = context.settle().then(() => 'pending');
    assert.equal(await Promise.race([answered, waited]), 'resolved', refusal);
    await context.settle();
    assert.equal(context.state, 'running', refusal);
    assert.deepEqual(changes, [], refusal);
    void context.suspend();
    const after = context.resume().then(
      () => 'resolved',
      (error: unknown) =>
        error instanceof DOMException ? error.name : 'other',
    );
    const settled = context.settle().then(() => 'pending');
    assert.equal(await Promise.race([after, settled]), answer);
    assert.equal(context.state, 'suspended', refusal);
    assert.deepEqual(changes, ['suspended'], refusal);
  }
});

void test('the fake moves currentTime in 10 ms chunks when quantumS is 0.01, while live timestamps stay exact', async () => {
  const page = new Page(0);
  const context = new FakeAudioContext({ page, quantumS: 0.01 });
  context.gesture(() => void context.resume());
  await context.settle();
  page.frame(25);
  assert.equal(us(context.currentTime), 20_000);
  assert.equal(us(context.getOutputTimestamp?.().contextTime ?? 0), 25_000);
});

void test('a closed fake rejects resume() and suspend() with InvalidStateError and rejects a resume() still waiting for a gesture', async () => {
  const page = new Page(0);
  const context = new FakeAudioContext({ page });
  const waiting = context.resume();
  await context.close();
  await assert.rejects(waiting, { name: 'InvalidStateError' });
  await assert.rejects(context.resume(), { name: 'InvalidStateError' });
  await assert.rejects(context.suspend(), { name: 'InvalidStateError' });
  assert.equal(context.state, 'closed');
});

void test('fake nodes record connections, source starts and stops, and AudioParam automation with its times, which cancelScheduledValues trims', async () => {
  const { page, context } = await started(0);
  const gain = context.createGain();
  gain.connect(context.destination);
  gain.gain
    .setValueAtTime(1, 0.5)
    .setTargetAtTime(0.4, 1, 0.02)
    .linearRampToValueAtTime(1, 2);
  gain.gain.cancelScheduledValues(1);
  assert.deepEqual(gain.gain.events, [
    { type: 'set', value: 1, time: 0.5, timeConstant: 0 },
  ]);
  const buffer = context.createBuffer(2, 48_000, 48_000);
  assert.equal(buffer.duration, 1);
  assert.equal(buffer.getChannelData(1).length, 48_000);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(gain);
  let ended = 0;
  source.onended = () => (ended += 1);
  source.start(0.5, 0.25);
  assert.throws(() => source.start(), { name: 'InvalidStateError' });
  assert.equal(source.endsAt, 1.25);
  assert.deepEqual(context.live(), [source]);
  page.frame(page.ms + 1250);
  assert.deepEqual(context.live(), []);
  assert.equal(context.finish(), 1);
  assert.equal(context.finish(), 0);
  assert.equal(ended, 1);
  gain.disconnect();
  assert.deepEqual(gain.outputs, []);
  context.declined = true;
  assert.throws(() => context.createBuffer(1, 1, 48_000), RangeError);
});

void test('the fake decodes as browsers do: it detaches the bytes it is given and makes a mono buffer of one sample per byte at its rate, and no bytes reject with EncodingError', async () => {
  const context = new FakeAudioContext({ page: new Page(0), sampleRate: 1000 });
  const bytes = new ArrayBuffer(1500);
  const buffer = await context.decodeAudioData(bytes);
  assert.deepEqual(
    [bytes.byteLength, buffer.numberOfChannels, buffer.length, buffer.duration],
    [0, 1, 1500, 1.5],
  );
  await assert.rejects(context.decodeAudioData(new ArrayBuffer(0)), {
    name: 'EncodingError',
  });
});

void test('a resume() made during an interruption settles when WebKit restarts the context by itself', async () => {
  const { context } = await started(0);
  context.interrupt();
  await context.settle();
  const answered = context.resume().then(() => 'resolved');
  context.endInterruption();
  const waited = context.settle().then(() => 'pending');
  assert.equal(await Promise.race([answered, waited]), 'resolved');
  assert.equal(context.state, 'running');
});
