import assert from 'node:assert/strict';
import test from 'node:test';
import { FakePlatform } from '../../../../packages/testkit/src/index';
import { FURY_SAVE } from '../../src/save/save';
import {
  FACTORY_KEYS,
  KEYBOARD_SAVE,
  readKeycap,
} from '../../src/save/keyboard';
import { FuryKeyboard, keyChange } from '../../src/keyboard';
import { FURY_INPUT, furyRunInput } from '../../src/input';

void test('each action has exactly two keys and a separate mouse control outside campaign storage', () => {
  assert.deepEqual(FURY_INPUT.keys, {
    KeyA: 'L',
    ArrowLeft: 'L',
    KeyD: 'R',
    ArrowRight: 'R',
    KeyW: 'sDown',
    ArrowUp: 'sDown',
    KeyS: 'P',
    ArrowDown: 'P',
  });
  assert.deepEqual(FURY_INPUT.mouse, {
    0: 'L',
    1: 'sDown',
    2: 'R',
    wheel: 'P',
  });
  assert.equal(KEYBOARD_SAVE.version, 2);
  assert.notEqual(KEYBOARD_SAVE.key, FURY_SAVE.key);
});

void test('a collision proposes an exact exchange without altering the other aliases or the saved layout', () => {
  const pick = { code: 'KeyS', label: 'S' };
  const { keys, occupied } = keyChange(
    FACTORY_KEYS,
    { pad: 'L', index: 0 },
    pick,
  );
  assert.deepEqual(occupied, { pad: 'P', index: 0 });
  assert.deepEqual(
    FACTORY_KEYS.L.map((k) => k.code),
    ['KeyA', 'ArrowLeft'],
  );
  assert.deepEqual(
    keys.L.map((k) => k.code),
    ['KeyS', 'ArrowLeft'],
  );
  assert.deepEqual(
    keys.P.map((k) => k.code),
    ['KeyA', 'ArrowDown'],
  );
  const other = keyChange(
    keys,
    { pad: 'P', index: 1 },
    { code: 'ArrowLeft', label: '←' },
  );
  assert.deepEqual(other.occupied, { pad: 'L', index: 1 });
  assert.deepEqual(
    other.keys.P.map((k) => k.code),
    ['KeyA', 'ArrowLeft'],
  );
  assert.deepEqual(
    other.keys.L.map((k) => k.code),
    ['KeyS', 'ArrowDown'],
  );
});

void test('a physical non-US key keeps its printed cap and a reload leaves campaign progress byte-for-byte intact', () => {
  const page = new FakePlatform({
    stored: { [FURY_SAVE.key]: 'existing progress' },
  });
  const keyboard = new FuryKeyboard();
  const leave = keyboard.open(page);
  const map = furyRunInput(() => false, 'desktop', keyboard.layout);
  assert.equal(map.keys?.KeyA, 'L');
  const cap = readKeycap('KeyQ', 'a');
  assert.deepEqual(cap, { code: 'KeyQ', label: 'A' });
  const before = map.keys;
  const edit = keyChange(keyboard.layout.get(), { pad: 'L', index: 0 }, cap);
  assert.equal(edit.occupied, undefined);
  assert.equal(keyboard.save(edit.keys), 'ok');
  assert.equal(before?.KeyA, 'L');
  assert.equal(map.keys?.KeyQ, 'L');
  assert.equal(map.keys?.KeyA, undefined);
  leave?.();
  const restored = new FuryKeyboard();
  const close = restored.open(page);
  assert.deepEqual(restored.layout.get().L[0], { code: 'KeyQ', label: 'A' });
  assert.equal(restored.save(FACTORY_KEYS), 'ok');
  close?.();
  const reset = new FuryKeyboard();
  const end = reset.open(page);
  assert.equal(reset.layout.get(), FACTORY_KEYS);
  end?.();
  assert.equal(page.kv.get(FURY_SAVE.key), 'existing progress');
});

void test('reserved and malformed keys keep an accessible layout and newer settings are never overwritten', () => {
  for (const code of [
    'Escape',
    'Tab',
    'ControlLeft',
    'MetaRight',
    'AltLeft',
    'ShiftRight',
    'Enter',
    'F8',
    'OSLeft',
    '__proto__',
    'constructor',
  ]) {
    assert.equal(readKeycap(code, 'x'), null);
  }
  assert.equal(readKeycap('KeyT', 'Dead'), null);
  assert.equal(readKeycap('KeyT', 'Process'), null);
  assert.equal(readKeycap('KeyT', '\u200B'), null);
  assert.deepEqual(readKeycap('IntlBackslash', '<'), {
    code: 'IntlBackslash',
    label: '<',
  });
  assert.deepEqual(readKeycap('Digit1', '&'), { code: 'Digit1', label: '&' });
  assert.deepEqual(readKeycap('KeyZ', 'ы'), { code: 'KeyZ', label: 'Ы' });
  assert.deepEqual(readKeycap('Numpad5', '5'), {
    code: 'Numpad5',
    label: 'N5',
  });
  assert.deepEqual(readKeycap('Space', ' '), { code: 'Space', label: 'Space' });
  for (const bad of [
    null,
    [],
    {},
    { ...FACTORY_KEYS, L: [] },
    { ...FACTORY_KEYS, P: FACTORY_KEYS.S },
    { ...FACTORY_KEYS, S: [{}, null] },
  ])
    assert.equal(KEYBOARD_SAVE.parse(bad), FACTORY_KEYS);
  const newer = JSON.stringify({ version: 40, data: { future: true } });
  const page = new FakePlatform({ stored: { [KEYBOARD_SAVE.key]: newer } });
  const keyboard = new FuryKeyboard();
  const close = keyboard.open(page);
  const { keys } = keyChange(
    FACTORY_KEYS,
    { pad: 'S', index: 0 },
    { code: 'Space', label: 'Space' },
  );
  assert.equal(keyboard.save(keys), 'blocked');
  assert.deepEqual(keyboard.layout.get(), keys);
  close?.();
  assert.equal(page.kv.get(KEYBOARD_SAVE.key), newer);
});

void test('a mobile page ignores desktop preferences and never takes a watcher', () => {
  const page = new FakePlatform({ deviceClass: 'mobile' });
  const keyboard = new FuryKeyboard();
  const { keys } = keyChange(
    FACTORY_KEYS,
    { pad: 'S', index: 0 },
    { code: 'Space', label: 'Space' },
  );
  page.kv.set(
    KEYBOARD_SAVE.key,
    JSON.stringify({ version: KEYBOARD_SAVE.version, data: keys }),
  );
  assert.equal(keyboard.open(page), undefined);
  assert.equal(keyboard.layout.get(), FACTORY_KEYS);
});

void test('Escape stays reserved for Pause with either three or four combat keys', () => {
  assert.deepEqual(FURY_INPUT.pause, ['Escape']);
  assert.equal(readKeycap('Escape', 'Escape'), null);
  for (const power of [false, true]) {
    const live = furyRunInput(
      () => false,
      'desktop',
      undefined,
      () => power,
    );
    assert.deepEqual(live.pause, ['Escape']);
    assert.equal(live.keys?.Escape, undefined);
  }
});
