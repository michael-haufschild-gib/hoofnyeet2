import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createBudget, DEVICE_BUDGETS } from '@kiln/core';
import { SoundBank } from '../src/index.ts';
import { FakeAudioContext, Page } from './support/rig.ts';

function recording(id: 'coin' | 'farm') {
  return new Uint8Array(
    readFileSync(new URL(`../../../public/audio/${id}.mp3`, import.meta.url)),
  );
}

void test('a mobile device decode at 48 or 96 kHz keeps the whole coin attack at 24 kHz and still releases its tail', async () => {
  const bytes = recording('coin');
  const copy = bytes.slice();
  for (const sampleRate of [48_000, 96_000]) {
    const context = new FakeAudioContext({ page: new Page(0), sampleRate });
    const budget = createBudget(DEVICE_BUDGETS.mobile);
    const sounds = new SoundBank(context, budget);
    const raw = context.createBuffer(1, 0.6 * sampleRate, sampleRate);
    raw.getChannelData(0)[0] = 0.125;
    raw.getChannelData(0)[sampleRate / 10] = -0.25;
    raw.getChannelData(0)[raw.length - 1] = 0.5;
    context.decodeAudioData = async () => raw;
    const held = await sounds.decode('coin', bytes, {
      group: 'fight',
      use: 'effect',
    });
    if (!held.ok) throw new Error(held.error);
    const { value } = held;
    const samples = value.getChannelData(0);
    assert.deepEqual(
      [value.sampleRate, value.length, value.duration],
      [24_000, 14_400, 0.6],
    );
    assert.deepEqual(
      [samples[0], samples[2400], samples.at(-1)],
      [0.125, -0.25, 0],
    );
    assert.equal(budget.used('audio'), 57_600);
    assert.equal(sounds.buffer('coin'), value);
    assert.deepEqual(bytes, copy);
    sounds.release('fight');
    assert.equal(budget.used('audio'), 0);
  }
});

void test('a 96 kHz mobile bank keeps both music channels on the original grid and rounds a partial last frame up', async () => {
  const context = new FakeAudioContext({
    page: new Page(0),
    sampleRate: 96_000,
  });
  const sounds = new SoundBank(context, createBudget(DEVICE_BUDGETS.mobile));
  const raw = context.createBuffer(2, 96_001, 96_000);
  raw.getChannelData(0)[96_000] = -0.5;
  raw.getChannelData(1)[48_000] = 0.75;
  context.decodeAudioData = async () => raw;
  const held = await sounds.decode('farm', recording('farm'), {
    group: 'fight',
    use: 'music',
  });
  if (!held.ok) throw new Error(held.error);
  const { value } = held;
  assert.deepEqual(
    [value.sampleRate, value.length, value.numberOfChannels],
    [48_000, 48_001, 2],
  );
  assert.equal(value.getChannelData(0)[48_000], -0.5);
  assert.equal(value.getChannelData(1)[24_000], 0.75);
  assert.equal(sounds.bytes, 384_008);
});

void test('a device that refuses the smaller buffer still plays its original decode and meters every byte', async () => {
  const context = new FakeAudioContext({
    page: new Page(0),
    sampleRate: 96_000,
  });
  const sounds = new SoundBank(context, createBudget(DEVICE_BUDGETS.mobile));
  const original = context.createBuffer(1, 57_600, 96_000);
  context.decodeAudioData = async () => original;
  context.declined = true;
  const held = await sounds.decode('coin', recording('coin'), {
    group: 'fight',
    use: 'effect',
  });
  if (!held.ok) throw new Error(held.error);
  assert.equal(held.value, original);
  assert.equal(sounds.bytes, 230_400);
});

void test('a rejected offline decode gets a fresh copy on the device and a 64 kHz output prefers the native track', async (t) => {
  const rates: number[] = [];
  class Recorder {
    readonly sampleRate: number;

    constructor(_channels: number, _length: number, rate: number) {
      this.sampleRate = rate;
    }

    async decodeAudioData(bytes: ArrayBuffer) {
      rates.push(this.sampleRate);
      structuredClone(bytes, { transfer: [bytes] });
      if (this.sampleRate === 22_050)
        throw new DOMException('Rate unsupported', 'EncodingError');
      return context.createBuffer(2, 44_100, this.sampleRate);
    }
  }
  for (const [name, value] of Object.entries({
    BaseAudioContext: FakeAudioContext,
    OfflineAudioContext: Recorder,
  })) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (prior) Object.defineProperty(globalThis, name, prior);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const context = new FakeAudioContext({
    page: new Page(0),
    sampleRate: 64_000,
  });
  const bank = new SoundBank(context, createBudget(DEVICE_BUDGETS.mobile));
  const coin = recording('coin');
  context.decodeAudioData = async (bytes) => {
    assert.deepEqual(new Uint8Array(bytes), coin);
    return context.createBuffer(1, 38_400, context.sampleRate);
  };
  await bank.decode('coin', coin, { group: 'fight', use: 'effect' });
  await bank.decode('farm', recording('farm'), {
    group: 'fight',
    use: 'music',
  });
  assert.deepEqual(rates, [22_050, 44_100]);
  assert.equal(bank.buffer('coin')?.sampleRate, 32_000);
  assert.equal(bank.buffer('farm')?.sampleRate, 44_100);
  assert.deepEqual(coin, recording('coin'));
});
