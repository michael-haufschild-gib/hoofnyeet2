import assert from 'node:assert/strict';
import test from 'node:test';
import { FakePlatform } from '../src/index.ts';

void test('two pads sharing a button send distinct samples and lose only the disconnected contact', () => {
  const { input } = new FakePlatform();
  const samples: unknown[] = [];
  input.onPad((mask, held, changes) => {
    samples.push([
      mask,
      held,
      changes.map((change) => [
        change.index,
        change.atMs,
        change.pressed,
        change.released,
        change.cancelled,
      ]),
    ]);
    return false;
  });
  const actions: unknown[] = [];
  input.onAction((action, ms) => actions.push([action, ms]));
  input.bind({
    pad: { 0: 'A' },
    chords: { gapMs: 33, pairs: [], cancel: 'cancel', release: [['A', 'up']] },
  });
  input.samplePad([0], 10, 0);
  input.samplePad([0], 15, 2);
  input.samplePad(null, 20, 2);
  input.samplePad([], 25, 0);
  assert.deepEqual(samples, [
    [1, 1, [[0, 10, 1, 0, false]]],
    [1, 1, [[2, 15, 1, 0, false]]],
    [0, 1, [[2, 20, 0, 1, true]]],
    [0, 0, [[0, 25, 0, 1, false]]],
  ]);
  assert.deepEqual(actions, [
    ['A', 10],
    ['A', 15],
    ['cancel', 20],
    ['up', 25],
  ]);
});

void test('a held gamepad button survives menu and run map changes without pressing twice or faking a user gesture', () => {
  const { input } = new FakePlatform();
  const events: unknown[] = [];
  input.onAction((action, stamp) => events.push([action, stamp]));
  input.onGesture((kind) => events.push(kind));
  const leave = input.onPad((mask) => {
    events.push(mask);
    return true;
  });
  input.samplePad([0], 5);
  input.bind({ pad: { 0: 'special', 4: 'left', 5: 'right' } });
  const cleanup = input.onPad(() => false);
  leave();
  input.samplePad([0, 4, 5], 15);
  input.samplePad([], 20);
  input.samplePad([0], 23);
  cleanup();
  assert.deepEqual(events, [1, ['left', 15], ['right', 15], ['special', 23]]);
});

void test('sampling both face buttons sends their paired action and lifting both sends the last release to the game and screen', () => {
  const { input } = new FakePlatform();
  const heard: unknown[] = [];
  input.bind({
    pad: { 0: 'top', 1: 'bottom' },
    chords: {
      gapMs: 66,
      pairs: [['top', 'bottom', 'pair']],
      release: [['top', 'lift']],
      cancel: 'cancel',
    },
  });
  input.onAction((action, ms) => heard.push([action, ms]));
  input.onPad((edges, held) => {
    heard.push([edges, held]);
    return false;
  });
  input.samplePad([0, 1], 14);
  input.samplePad([0, 1], 18);
  input.samplePad([], 26);
  assert.deepEqual(heard, [
    [3, 3],
    ['top', 14],
    ['pair', 14],
    [0, 0],
    ['lift', 26],
  ]);
});

void test('locked pad and keyboard actions keep their gesture and hold without pressing until a fresh edge', () => {
  const page = new FakePlatform();
  let unlocked = false;
  const heard: unknown[] = [];
  page.input.bind({
    pad: { 6: 'trigger' },
    enabled: () => unlocked,
  });
  page.input.onAction((key, stamp) => heard.push([key, stamp]));
  page.input.onGesture((kind) => heard.push(kind));
  page.press('trigger', 2, 'keydown');
  page.input.samplePad([6], 5);
  unlocked = true;
  page.input.samplePad([6], 10);
  page.input.samplePad([], 12);
  page.input.samplePad([6], 15);
  page.press('trigger', 22, 'keydown');
  assert.deepEqual(heard, [
    'keydown',
    ['trigger', 15],
    'keydown',
    ['trigger', 22],
  ]);
});

void test('two controller taps within a rolled pair span both lifts and preserve the next press after an expired sequence', () => {
  const { input } = new FakePlatform();
  const heard: unknown[] = [];
  input.bind({
    pad: { 0: 'top', 1: 'bottom' },
    chords: {
      gapMs: 33,
      roll: true,
      sequenceMs: 200,
      pairs: [['top', 'bottom', 'pair']],
      release: [],
      cancel: 'break',
    },
  });
  input.onAction((action, ms) => heard.push([action, ms]));
  input.samplePad([0], 10);
  input.samplePad([], 30);
  input.samplePad([1], 43);
  input.samplePad([], 45);
  input.samplePad([0], 243.5);
  assert.deepEqual(heard, [
    ['top', 10],
    ['pair', 43],
    ['break', 243.5],
    ['top', 243.5],
  ]);
});
