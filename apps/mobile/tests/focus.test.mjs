import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MobileSound } from '../src/focus.ts';
import { MobileLife } from '../src/lifecycle.ts';

function claim(sequence, state, interruptedAt = 0) {
  return { sequence, state, interruptedAt };
}

function phone(first = 'granted') {
  const calls = [];
  const events = [];
  const life = new MobileLife();
  const bridge = {
    state: first,
    seq: 0,
    async acquire() {
      calls.push('acquire');
      return claim(++this.seq, this.state);
    },
    async abandon() {
      calls.push('abandon');
      return claim(++this.seq, 'idle');
    },
  };
  const sound = new MobileSound(bridge, life.interrupt);
  life.on((event) => {
    events.push(event);
    sound.setActive(life.visibility === 'visible');
  });
  life.state({ isActive: true });
  sound.preference(true, false);
  const press = async () => {
    sound.gesture();
    await Promise.resolve();
  };
  const status = () => [sound.output.get(), sound.availability.get()];
  return { bridge, calls, life, sound, status, press, events };
}

void test('startup does not claim the speaker until the first gesture and kicks never re-request a live lease', async () => {
  const { calls, press, status } = phone();
  assert.deepEqual(status(), [false, 'tap']);
  assert.deepEqual(calls, []);
  await press();
  for (let i = 0; i < 100; i++) await press();
  assert.deepEqual(calls, ['acquire']);
  assert.deepEqual(status(), [true, 'on']);
});

void test('denied audio stays quiet through button mashing then a brief OS pause allows the next tap', async () => {
  const { bridge, calls, press, sound, status, events } = phone('denied');
  await press();
  for (let i = 0; i < 100; i++) await press();
  assert.deepEqual(calls, ['acquire']);
  assert.deepEqual(status(), [false, 'unavailable']);
  sound.receive(claim(++bridge.seq, 'idle'));
  bridge.state = 'granted';
  assert.deepEqual(status(), [false, 'tap']);
  await press();
  assert.deepEqual(status(), [true, 'on']);
  assert.deepEqual(calls, ['acquire', 'acquire']);
  assert.deepEqual(events, ['visible']);
});

void test('explicitly re-enabling a channel after a refusal retries even when the other channel remains enabled', async () => {
  const { bridge, calls, press, sound, status } = phone('denied');
  await press();
  bridge.state = 'granted';
  sound.preference(true, false);
  assert.deepEqual(calls, ['acquire']);
  sound.preference(true, true);
  await Promise.resolve();
  assert.deepEqual(calls, ['acquire', 'acquire']);
  assert.deepEqual(status(), [true, 'on']);
});

void test('a grant that overtakes the headphone loss still pauses and stays muted until manual resume', async () => {
  const { bridge, events, sound, press, status, calls } = phone();
  await press();
  bridge.seq = 3;
  sound.receive(claim(3, 'granted', 2));
  sound.receive(claim(2, 'route', 2));
  await Promise.resolve();
  assert.deepEqual(events, ['visible', 'hidden', 'visible']);
  assert.deepEqual(status(), [false, 'tap']);
  assert.deepEqual(calls, ['acquire', 'abandon']);
  await press();
  assert.deepEqual(status(), [true, 'on']);
  assert.deepEqual(calls, ['acquire', 'abandon', 'acquire']);
});

void test('a call with no interruption end relinquishes the old claim before reacquiring on the next gesture', async () => {
  const { bridge, events, sound, press, status, calls } = phone();
  await press();
  sound.receive(claim(++bridge.seq, 'interrupted', 2));
  await press();
  await Promise.resolve();
  assert.deepEqual(events, ['visible', 'hidden', 'visible']);
  assert.deepEqual(calls, ['acquire', 'abandon', 'acquire']);
  assert.deepEqual(status(), [true, 'on']);
});

void test('backgrounding while a lease is pending invalidates its reply and a late grant cannot open output', async () => {
  const { bridge, calls, life, sound, press, status } = phone();
  const first = Promise.withResolvers();
  bridge.acquire = () => first.promise;
  await press();
  life.state({ isActive: false });
  await press();
  first.resolve(claim(2, 'granted'));
  await Promise.resolve();
  life.state({ isActive: true });
  sound.receive(claim(2, 'granted'));
  assert.deepEqual(status(), [false, 'tap']);
  assert.deepEqual(calls, ['abandon']);
});

void test('manual silence survives backgrounding and duplicate release replies after disposal', async () => {
  const { life, bridge, calls, sound, press, status } = phone();
  await press();
  sound.preference(false, true);
  life.state({ isActive: false });
  life.state({ isActive: true });
  await press();
  sound.dispose();
  sound.dispose();
  sound.receive(claim(++bridge.seq, 'granted'));
  await press();
  assert.deepEqual(status(), [false, 'tap']);
  assert.deepEqual(calls, ['acquire', 'abandon']);
});

void test('a rejected lease keeps playing quietly and an explicit retry can reopen sound', async () => {
  const { bridge, press, sound, status } = phone();
  bridge.acquire = () => Promise.reject(new Error('busy'));
  await press();
  assert.deepEqual(status(), [false, 'unavailable']);
  bridge.acquire = () => Promise.resolve(claim(++bridge.seq, 'granted'));
  sound.preference(true, true);
  await Promise.resolve();
  assert.deepEqual(status(), [true, 'on']);
});
