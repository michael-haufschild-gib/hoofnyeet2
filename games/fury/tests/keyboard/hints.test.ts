import assert from 'node:assert/strict';
import test from 'node:test';
import { signal } from '../../../../packages/core/src/index';
import { FACTORY_KEYS } from '../../src/save/keyboard';
import { FuryKeyboard, keyChange } from '../../src/keyboard';
import { createFury } from '../../src/sim/sim';
import { STRIKE } from '../../src/sim/tuning';
import { SideHint } from '../../src/view/controls/hint';
import { inkLabel } from '../../src/view/controls/keycap';
import { playButtons } from '../combat/entrants';

void test('the opening lesson follows the active controller without changing the player’s keyboard', (t) => {
  const text = inkLabel('', 34);
  const cue = new SideHint(text);
  t.after(() => cue.view.destroy({ children: true }));
  const keys = new FuryKeyboard();
  const s = createFury({ seed: 11, tutorial: 'hints' });
  while (s.phase === 'intro' && s.step < 720) playButtons(s);
  for (const [pad, expected] of [
    ['xbox', 'HOOF LEFT · LB\nYEET RIGHT · RB'],
    ['playstation', 'HOOF LEFT · L1\nYEET RIGHT · R1'],
    ['deck', 'HOOF LEFT · L1\nYEET RIGHT · R1'],
    ['standard', 'HOOF LEFT\nYEET RIGHT'],
    [false, 'HOOF LEFT\nYEET RIGHT'],
  ] as const) {
    keys.pad.set(pad);
    assert.equal(cue.teach(s, keys.legend), true);
    assert.equal(text.text, expected);
    assert.equal(keys.layout.get(), FACTORY_KEYS);
  }
});

void test('the opening lesson names both primary bindings, follows the remaining leg and reflects a pause edit on the next frame', (t) => {
  const text = inkLabel('', 34);
  const cue = new SideHint(text);
  t.after(() => cue.view.destroy({ children: true }));
  const first = keyChange(
    FACTORY_KEYS,
    { pad: 'L', index: 0 },
    { code: 'KeyQ', label: 'Q' },
  ).keys;
  const keys = signal(
    keyChange(first, { pad: 'R', index: 0 }, { code: 'KeyY', label: 'Z' }).keys,
  );
  const s = createFury({ seed: 7, tutorial: true });
  while (s.step < 720 && !s.enemies.some((e) => e.d <= STRIKE)) playButtons(s);
  assert.equal(cue.teach(s, keys.get()), true);
  assert.equal(text.text, 'Q OR Z\nOR BOTH!');
  playButtons(s, 'R');
  assert.equal(cue.teach(s, keys.get()), true);
  assert.equal(text.text, 'KICK LEFT · Q');
  keys.set(
    keyChange(first, { pad: 'S', index: 0 }, { code: 'Space', label: 'Space' })
      .keys,
  );
  playButtons(s, 'L');
  assert.equal(cue.teach(s, keys.get()), true);
  assert.equal(text.text, '5 HITS = SPECIAL · SPACE');
  assert.equal(cue.teach(s, FACTORY_KEYS), true);
  assert.equal(text.text, '5 HITS = SPECIAL');
  s.wave = 1;
  assert.equal(cue.teach(s, keys.get()), false);
});
