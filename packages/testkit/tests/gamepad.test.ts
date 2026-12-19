import assert from 'node:assert/strict';
import test from 'node:test';
import { FakePlatform } from '../src/index.ts';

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
