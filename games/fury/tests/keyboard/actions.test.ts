import assert from 'node:assert/strict';
import test from 'node:test';
import { FACTORY_KEYS } from '../../src/save/keyboard';
import { signal } from '../../../../packages/core/src/index';
import { InputChords } from '../../../../packages/platform/src/index';
import { FURY_CHORDS, FURY_INPUT, furyRunInput } from '../../src/input';
import type { FuryAction } from '../../src/sim/def';
import type { FootPad } from '../../src/sim/types/footwork';
import { PracticeFingers, practiceKey } from '../../src/ui/moves/rehearsal';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import { specialCost } from '../../src/sim/types/special';
import {
  lessonWave,
  checkBankedTap,
  marchingSheep,
  playButtons,
} from '../combat/entrants';

const layout = {
  mouse: FACTORY_KEYS.mouse,
  L: [{ code: 'KeyQ', label: 'A' }],
  R: [{ code: 'KeyY', label: 'Z' }],
  S: [{ code: 'Space', label: 'Space' }],
  P: [{ code: 'Digit1', label: '&' }],
};
const custom = signal(layout);
const map = furyRunInput(() => false, 'desktop', custom);

function action(code: string) {
  const found = map.keys?.[code];
  if (found === undefined) throw new Error('No action for ' + code);
  return found;
}

void test('a keyboard chosen before launch replaces the fight keys while retaining gamepad, mouse and chord rules', () => {
  assert.deepEqual(map.keys, {
    KeyQ: 'L',
    KeyY: 'R',
    Space: 'sDown',
    Digit1: 'P',
  });
  assert.equal(map.pad, FURY_INPUT.pad);
  assert.equal(map.mouse, FURY_INPUT.mouse);
  assert.equal(map.chords?.pairs, FURY_CHORDS.pairs);
  assert.equal(map.chords?.sequenceMs, 350);
  assert.equal(map.chords?.gapMs, 33);
  assert.equal(practiceKey('KeyQ', map.keys), 'L');
  assert.equal(practiceKey('KeyA', map.keys), null);
  assert.equal(practiceKey('Space', map.keys), 'S');
});

function checkPair(held: FootPad, next: FootPad) {
  const left = layout[held][0]?.code ?? '';
  const right = layout[next][0]?.code ?? '';
  const chord = new InputChords<FuryAction>(FURY_CHORDS);
  const trial = new PracticeFingers();
  const down = chord.press(left, action(left), 1000);
  const pair = chord.press(right, action(right), 1025);
  for (const [code, stamp] of [
    [left, 1000],
    [right, 1025],
  ] as const) {
    const key = practiceKey(code, map.keys);
    if (!key) throw new Error('Unbound practice key');
    const edge = trial.down(code, key, stamp);
    assert.equal(edge?.key, key);
    assert.equal(edge?.held, code === right ? held : undefined);
    assert.equal(trial.down(code, key, stamp), null);
  }
  if (held !== 'S' && next !== 'S') return pair;
  const s = lessonWave(26);
  marchingSheep(s, 30, 1);
  playButtons(s, down);
  playButtons(s);
  playButtons(s);
  playButtons(s, pair);
  for (const key of [left, right]) {
    const release = chord.release(key);
    if (release) playButtons(s, release);
  }
  for (let t = 0; t < 12; t++) playButtons(s);
  assert.equal(s.meter.solo, undefined);
  assert.equal(s.meter.special, undefined);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(specialCharge(s), specialCost(s.stop));
  assert.equal(specialReady(s), true);
  return pair;
}

void test('the remapped three chords agree in both orders in play and practice and POWER with SPECIAL preserves gold', () => {
  for (const [first, second] of [
    ['L', 'R'],
    ['P', 'R'],
    ['P', 'S'],
  ] as const) {
    assert.deepEqual(checkPair(first, second), { key: second, held: first });
    assert.deepEqual(checkPair(second, first), { key: first, held: second });
  }
});

void test('a paused remap drops a pending SPECIAL and its old release and reads the new code on resume', () => {
  const keys = signal(layout);
  const input = furyRunInput(() => true, 'desktop', keys);
  const before = input.keys;
  const s = lessonWave(26);
  marchingSheep(s, 30, 1);
  const pressed = new InputChords<FuryAction>(FURY_CHORDS);
  playButtons(s, pressed.press('Space', action('Space'), 1000));
  keys.set({ ...layout, S: [{ code: 'KeyH', label: 'H' }] });
  const cancel = pressed.clear();
  assert.equal(cancel, 'cancel');
  playButtons(s, cancel);
  assert.equal(pressed.release('Space'), undefined);
  assert.equal(before?.Space, 'sDown');
  assert.equal(input.keys?.Space, undefined);
  assert.equal(input.keys?.KeyH, 'sDown');
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(s.meter.solo, undefined);
  checkBankedTap(s);
});

void test('a three-button opening and demolition skip POWER combinations without swallowing either kick or the SPECIAL lift', () => {
  let unlocked = false;
  let bonus = false;
  const layout = furyRunInput(
    () => bonus,
    'desktop',
    custom,
    () => unlocked,
  );
  const hands = new InputChords(
    layout.chords ?? assert.fail('missing chord rules'),
  );
  assert.equal(hands.press(1, 'L', 0), 'L');
  assert.equal(hands.release(1), undefined);
  assert.equal(hands.press(2, 'R', 25), 'R');
  assert.equal(hands.release(2), undefined);
  assert.equal(hands.interruption(1000), undefined);
  assert.equal(hands.press(3, 'sDown', 1000), 'sDown');
  assert.equal(hands.release(3), 'sUp');
  unlocked = true;
  assert.equal(hands.press(4, 'P', 1022), 'P');
  hands.release(4);
  assert.deepEqual(hands.press(5, 'sDown', 1055), { key: 'S', held: 'P' });
  assert.equal(hands.release(5), 'sUp');
  assert.equal(hands.interruption(1405), undefined);
  assert.equal(hands.interruption(1406), 'cancel');
  bonus = true;
  assert.equal(hands.interruption(1406), undefined);
  assert.equal(hands.press(1, 'R', 1410), 'R');
  assert.equal(hands.press(2, 'L', 1411), 'L');
});
