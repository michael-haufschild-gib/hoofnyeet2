import assert from 'node:assert/strict';
import test from 'node:test';
import { createFury } from '../../src/sim/sim';
import { STRIKE } from '../../src/sim/tuning';
import { SideHint } from '../../src/view/controls/hint';
import { inkLabel } from '../../src/view/controls/keycap';
import { playButtons } from '../combat/entrants';

void test('the first two sheep share the prompt until one hoof lands and the survivor gets its own arrow', (t) => {
  const text = inkLabel('', 34);
  const cue = new SideHint(text);
  t.after(() => cue.view.destroy({ children: true }));
  const s = createFury({ seed: 7, tutorial: true });
  while (s.step < 720 && !s.enemies.some((e) => e.d <= STRIKE)) playButtons(s);
  assert.equal(cue.teach(s), true);
  assert.equal(text.text, 'EITHER SIDE\nOR BOTH!');
  assert.equal(cue.view.children[1]?.visible, false);
  playButtons(s, 'R');
  assert.equal(cue.teach(s), true);
  assert.equal(text.text, 'KICK LEFT');
  assert.equal(cue.view.children[1]?.visible, true);
  playButtons(s, 'L');
  assert.equal(cue.teach(s), true);
  assert.equal(text.text, '5 HITS = SPECIAL');
  assert.equal(cue.view.children[1]?.visible, false);
  s.wave = 1;
  assert.equal(cue.teach(s), false);
});

void test('the fresh Daily teaches both button names without making an attacker wait', (t) => {
  const text = inkLabel('', 34);
  const cue = new SideHint(text);
  t.after(() => cue.view.destroy({ children: true }));
  const s = createFury({ seed: 11, tutorial: 'hints' });
  while (s.step < 720 && s.phase !== 'wave') playButtons(s);
  assert.equal(
    s.chart.some((n) => n.wait),
    false,
  );
  assert.equal(cue.teach(s), true);
  assert.equal(text.text, 'HOOF LEFT\nYEET RIGHT');
  s.tally.hits = 2;
  assert.equal(cue.teach(s), true);
  assert.equal(text.text, '5 HITS = SPECIAL');
});
