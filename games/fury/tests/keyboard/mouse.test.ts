import assert from 'node:assert/strict';
import test from 'node:test';
import { FakePlatform } from '../../../../packages/testkit/src/index';
import { FuryKeyboard, mouseChange } from '../../src/keyboard';
import { FURY_INPUT, furyRunInput } from '../../src/input';
import {
  FACTORY_KEYS,
  KEYBOARD_SAVE,
  KEY_ROWS,
  readKeycap,
} from '../../src/save/keyboard';
import { chooseMouse } from '../../src/ui/keyboard/edit';

function key(code: string) {
  return readKeycap(code, code.slice(-1)) ?? assert.fail(code);
}
function legacy() {
  return {
    L: ['KeyA', 'KeyF', 'ArrowLeft'].map(key),
    P: ['KeyE', 'ArrowDown'].map(key),
    S: ['KeyW', 'ArrowUp'].map(key),
    R: ['KeyS', 'KeyD', 'KeyJ', 'ArrowRight'].map(key),
  };
}

function upgrade(data: unknown) {
  const page = new FakePlatform({
    stored: { [KEYBOARD_SAVE.key]: JSON.stringify({ version: 1, data }) },
  });
  const keyboard = new FuryKeyboard();
  const close = keyboard.open(page);
  const keys = keyboard.layout.get();
  close?.();
  const wire = JSON.parse(page.kv.get(KEYBOARD_SAVE.key) ?? '{}');
  assert.deepEqual(wire, { version: 2, data: keys });
  return keys;
}

void test('the old defaults upgrade to two keys, preserve deliberate changes in dropped slots and reject a damaged file', () => {
  assert.equal(upgrade(legacy()), FACTORY_KEYS);
  assert.equal(upgrade({}), FACTORY_KEYS);
  const old = legacy();
  old.L[1] = key('KeyQ');
  old.P[0] = key('KeyZ');
  old.R[2] = key('Space');
  const layout = upgrade(old);
  assert.deepEqual(layout.L, [key('KeyA'), key('KeyQ')]);
  assert.deepEqual(layout.P, [key('KeyZ'), key('ArrowDown')]);
  assert.deepEqual(layout.R, [key('KeyD'), key('Space')]);
  assert.deepEqual(layout.S, FACTORY_KEYS.S);
  assert.deepEqual(layout.mouse, FACTORY_KEYS.mouse);
});

void test('a legacy swap with S, a changed right primary and three explicit left keys yield eight unique usable bindings', () => {
  const old = legacy();
  old.P[0] = key('KeyS');
  old.R[0] = key('KeyE');
  old.L = ['KeyB', 'KeyC', 'KeyG'].map(key);
  const layout = upgrade(old);
  assert.deepEqual(layout.L, [key('KeyB'), key('KeyC')]);
  assert.deepEqual(layout.P, [key('KeyS'), key('ArrowDown')]);
  assert.deepEqual(layout.R, [key('KeyE'), key('ArrowRight')]);
  assert.equal(
    new Set(KEY_ROWS.flatMap((pad) => layout[pad].map((k) => k.code))).size,
    8,
  );
});

void test('remapping side buttons and exchanging scroll with middle click survives reload and leaves every key alone', () => {
  const page = new FakePlatform();
  const keyboard = new FuryKeyboard();
  const close = keyboard.open(page);
  const map = furyRunInput(() => false, 'desktop', keyboard.layout);
  const initial = map.mouse;
  const hoof = mouseChange(FACTORY_KEYS, 'L', 3);
  const yeet = mouseChange(hoof.keys, 'R', 4);
  const swap = chooseMouse(yeet.keys, 'S', 'wheel', true);
  if (swap.mode !== 'swap') assert.fail('missing swap');
  assert.deepEqual(swap.keys.mouse, { L: 3, P: 'wheel', S: 1, R: 4 });
  assert.deepEqual(swap.proposal.mouse, { L: 3, P: 1, S: 'wheel', R: 4 });
  assert.equal(keyboard.save(swap.proposal), 'ok');
  assert.deepEqual(initial, FURY_INPUT.mouse);
  assert.deepEqual(map.mouse, { 3: 'L', 1: 'P', 4: 'R', wheel: 'sDown' });
  assert.deepEqual(map.keys, FURY_INPUT.keys);
  close?.();
  const loaded = new FuryKeyboard();
  const leave = loaded.open(page);
  assert.deepEqual(loaded.layout.get(), swap.proposal);
  leave?.();
});

void test('a reserved wheel can be exchanged without naming a locked ability and a bogus mouse binding never reaches combat', () => {
  const swap = chooseMouse(FACTORY_KEYS, 'L', 'wheel', false);
  assert.equal(
    swap.message,
    'Scroll ↕ is reserved. Swap it with Left click on HOOF?',
  );
  for (const invalid of [null, '3', -1, 1.6, 16, {}, 'back', 0]) {
    const bad = {
      ...FACTORY_KEYS,
      mouse: { ...FACTORY_KEYS.mouse, P: invalid },
    };
    assert.equal(KEYBOARD_SAVE.parse(bad), FACTORY_KEYS);
  }
  const extra = chooseMouse(FACTORY_KEYS, 'S', 8, true);
  assert.equal(extra.message, 'SPECIAL now uses Mouse 9.');
  assert.equal(KEYBOARD_SAVE.parse(extra.keys).mouse.S, 8);
});
