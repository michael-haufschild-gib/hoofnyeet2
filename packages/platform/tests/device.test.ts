import assert from 'node:assert/strict';
import test from 'node:test';
import type { CapsPort } from '@kiln/core';
import {
  classifyDevice,
  LONGEST_PULSE_MS,
  prefersReducedData,
  vibrationOf,
  webCaps,
  webHaptics,
} from '../src/device.ts';
import { FakePage } from './support/page.ts';

const DESKTOP: CapsPort = {
  pointer: 'fine',
  touchPoints: 0,
  platform: 'MacIntel',
  vibration: 'none',
  motion: 'full',
};

void test('classifyDevice calls a coarse pointer, an iPad claiming MacIntel with touch, and an unknown pointer mobile', () => {
  const rows: [Partial<CapsPort>, string][] = [
    [{}, 'desktop'],
    [{ pointer: 'coarse', platform: 'Linux armv8l', touchPoints: 5 }, 'mobile'],
    [{ pointer: 'fine', platform: 'MacIntel', touchPoints: 5 }, 'mobile'],
    [{ pointer: 'fine', platform: 'MacIntel', touchPoints: 1 }, 'desktop'],
    [{ pointer: 'fine', platform: 'Win32', touchPoints: 10 }, 'desktop'],
    [{ pointer: 'unknown' }, 'mobile'],
    [{ pointer: 'none' }, 'desktop'],
  ];
  assert.deepEqual(
    rows.map(([caps]) => classifyDevice({ ...DESKTOP, ...caps })),
    rows.map(([, expected]) => expected),
  );
});

void test('webCaps reads the pointer and motion media queries, touch points, platform and vibration from the page', () => {
  const page = new FakePage();
  page.matching.add('(pointer: coarse)');
  page.matching.add('(prefers-reduced-motion: reduce)');
  Object.assign(page.navigator, {
    maxTouchPoints: 5,
    platform: 'iPhone',
    vibrate: () => true,
  });
  assert.deepEqual(webCaps(page), {
    pointer: 'coarse',
    touchPoints: 5,
    platform: 'iPhone',
    vibration: 'supported',
    motion: 'reduced',
  });
});

void test('webCaps reads an unknown pointer, no touch, a hidden platform and no vibration as such', () => {
  const page = new FakePage();
  assert.deepEqual(webCaps(page), {
    pointer: 'unknown',
    touchPoints: 0,
    platform: '',
    vibration: 'none',
    motion: 'full',
  });
  page.matching.add('(pointer: fine)');
  assert.equal(webCaps(page).pointer, 'fine');
});

void test('prefersReducedData accepts either the browser data saver or the reduced data media query, and defaults to full data', () => {
  const page = new FakePage();
  assert.equal(prefersReducedData(page), false);
  const connection = { saveData: true };
  Object.assign(page.navigator, { connection });
  assert.equal(prefersReducedData(page), true);
  connection.saveData = false;
  assert.equal(prefersReducedData(page), false);
  page.matching.add('(prefers-reduced-data: reduce)');
  assert.equal(prefersReducedData(page), true);
});

void test('vibrationOf rounds pulse lengths and keeps them within 0 and LONGEST_PULSE_MS, so a stray -1 cannot buzz for hours', () => {
  assert.equal(vibrationOf(12.6), 13);
  assert.equal(vibrationOf(-1), 0);
  assert.equal(vibrationOf(Number.NaN), 0);
  assert.deepEqual(vibrationOf([30, 20.4, 1e9]), [30, 20, LONGEST_PULSE_MS]);
});

void test('haptics vibrate only once the page is activated, by the browser record or else a gesture seen, and never without vibrate', () => {
  const pulses: unknown[] = [];
  const activation = { hasBeenActive: false, isActive: false };
  const navigator = {
    vibrate: (pattern: VibratePattern | Iterable<number>) =>
      pulses.push(pattern) > 0,
    userActivation: activation,
  };
  const haptics = webHaptics({ navigator }, () => true);
  haptics.pulse(20);
  activation.hasBeenActive = true;
  haptics.pulse([10, 5, 10]);
  let gestured = false;
  const older = webHaptics(
    { navigator: { vibrate: navigator.vibrate } },
    () => gestured,
  );
  older.pulse(30);
  gestured = true;
  older.pulse(40);
  webHaptics({ navigator: {} }, () => true).pulse(50);
  assert.deepEqual(pulses, [[10, 5, 10], 40]);
});
