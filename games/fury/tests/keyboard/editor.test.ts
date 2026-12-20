import assert from 'node:assert/strict';
import test from 'node:test';
import { FACTORY_KEYS } from '../../src/save/keyboard';
import { keyChange } from '../../src/keyboard';
import { captureKey, type KeyEdit } from '../../src/ui/keyboard/edit';
import {
  actionSymbol,
  pressedSigns,
  practicePress,
  type PracticeTurn,
} from '../../src/ui/moves/rehearsal';
import { FOOTWORK } from '../../src/sim/footwork';

const edit: KeyEdit = {
  mode: 'capture',
  keys: FACTORY_KEYS,
  slot: { pad: 'S', index: 0 },
};
const press = {
  code: 'Space',
  key: ' ',
  repeat: false,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  isComposing: false,
};

void test('the editor keeps a collision pending, an explicit swap moves both bindings and a declined change leaves both in place', () => {
  const ask = captureKey(edit, { ...press, code: 'KeyE', key: 'e' });
  if (ask?.mode !== 'swap') throw new Error('Expected a pending swap');
  assert.equal(ask.keys, FACTORY_KEYS);
  assert.equal(ask.message, 'E is POWER. Swap it with W on SPECIAL?');
  assert.deepEqual(
    ask.proposal.S.map((k) => k.code),
    ['KeyE', 'ArrowUp'],
  );
  assert.deepEqual(
    ask.proposal.P.map((k) => k.code),
    ['KeyW', 'ArrowDown'],
  );
  assert.deepEqual(
    ask.keys.S.map((k) => k.code),
    ['KeyW', 'ArrowUp'],
  );
  const space = captureKey(edit, press);
  assert.equal(space?.mode, 'idle');
  assert.equal(space?.keys.S[0]?.label, 'Space');
  assert.equal(FACTORY_KEYS.S[0]?.label, 'W');
});

void test('navigation exits capture, repeated or composing input never assigns and editing a dead key stays in capture', () => {
  for (const flag of [
    'ctrlKey',
    'altKey',
    'metaKey',
    'repeat',
    'isComposing',
  ]) {
    assert.equal(captureKey(edit, { ...press, [flag]: true }), null);
  }
  assert.equal(
    captureKey(edit, { ...press, code: 'Escape', key: 'Escape' }),
    null,
  );
  assert.equal(
    captureKey(edit, { ...press, code: 'Tab', key: 'Tab' })?.mode,
    'idle',
  );
  const rejected = captureKey(edit, { ...press, code: 'Quote', key: 'Dead' });
  assert.equal(rejected?.mode, 'capture');
  assert.equal(rejected?.keys, FACTORY_KEYS);
  assert.equal(
    rejected?.message,
    'Use a letter, number, arrow, symbol or Space.',
  );
});

void test('a rebound arrow and Space appear on the matching move and its ordered live receipt while default signs stay directional', () => {
  const shifted = keyChange(
    FACTORY_KEYS,
    { pad: 'P', index: 0 },
    { code: 'ArrowRight', label: '→' },
  ).keys;
  const keys = keyChange(
    shifted,
    { pad: 'S', index: 0 },
    { code: 'Space', label: 'Space' },
  ).keys;
  assert.equal(actionSymbol('P', keys), '→');
  assert.equal(actionSymbol('R', keys), 'S');
  assert.equal(actionSymbol('S', keys), '␣');
  assert.equal(actionSymbol('S', FACTORY_KEYS), '↑');
  const figure = FOOTWORK.find((f) => f.notes[0]?.key === 'RP');
  if (!figure) throw new Error('Missing opening POWER chord');
  let round: PracticeTurn = { mode: 'ready' };
  round = practicePress(figure, round, { key: 'R', tick: 10, beat: 0.5 });
  round = practicePress(figure, round, {
    key: 'P',
    held: 'R',
    tick: 11,
    beat: 0.5,
  });
  assert.equal(pressedSigns(round, 0, 2, keys), 'S→');
  assert.equal(pressedSigns(round, 0, 2), '→↓');
});
