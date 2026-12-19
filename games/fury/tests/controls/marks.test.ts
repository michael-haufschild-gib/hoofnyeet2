import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { random } from '../../../../packages/core/src/index';
import { placeEnemy } from '../../src/sim/combat/paths';
import { createFury } from '../../src/sim/sim';
import { REACH, STRIKE } from '../../src/sim/tuning';
import { Pads } from '../../src/view/pads';
import { laneDepth } from '../../src/view/players/runway';
import { fitLayout } from '../../src/view/stage';
import { marchingSheep } from '../combat/entrants';
import { weaponStage } from '../support/weapon-stage';

async function floor(t: TestContext) {
  const { art, cast, layout } = await weaponStage(t);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  const pads = new Pads(art, random(11));
  const { marks } = pads;
  t.after(() => {
    pads.view.destroy({ children: true, context: true });
    if (!marks.destroyed) marks.destroy({ children: true, context: true });
  });
  const draw = (fit = layout) => {
    cast.update(s, s.time, 0, fit.span);
    pads.update(s, fit, cast, 0);
  };
  draw();
  const [left, cue, right, far] = marks.children;
  if (!left || !cue || !right || !far) throw new Error('Missing floor marks');
  return { s, marks, left, cue, right, far, layout, draw };
}

function paints(mark: Pads['marks']['children'][number]) {
  return mark.context.instructions.flatMap((ink) =>
    ink.action === 'fill' || ink.action === 'stroke'
      ? [[ink.data.style.color, ink.data.style.alpha]]
      : [],
  );
}

void test('a closing ring reuses both floor marks and shows gold only when the scuffed hoof can drive again', async (t) => {
  const { s, marks, left, cue, right, far, draw } = await floor(t);
  s.stop = 24;
  const sheep = marchingSheep(s, 0.6, -1);
  draw();
  const first = left.context.instructions[0];
  const other = right.context.instructions[0];
  const ring = cue.context.instructions[0];
  assert.deepEqual(paints(left), [
    [0xed2947, 0.1],
    [0xed2947, 0.32],
    [0xffffff, 0.4],
  ]);
  assert.deepEqual(paints(right)[0], [0x08b8a9, 0.1]);
  assert.equal(cue.visible, true);
  assert.equal(far.visible, false);
  assert.equal(cue.getLocalBounds().minX, -STRIKE - 122);
  draw();
  assert.equal(cue.context.instructions[0], ring);
  s.time = 0.2;
  placeEnemy(sheep, s.time);
  draw();
  assert.equal(left.context.instructions[0], first);
  assert.equal(right.context.instructions[0], other);
  assert.equal(cue.getLocalBounds().minX, -STRIKE - 92);
  s.time = 0.6;
  placeEnemy(sheep, s.time);
  s.pony.scuffedUntil = { [-1]: 1 };
  draw();
  assert.deepEqual(paints(left), [
    [0xed2947, 0.22],
    [0xfff3a0, 0.7],
    [0xffffff, 0.86],
  ]);
  assert.deepEqual(paints(cue), [[0xfff3a0, 0.9]]);
  s.pony.scuffedUntil = {};
  draw();
  assert.deepEqual(paints(left).slice(1), [
    [0xffc51d, 0.7],
    [0xffffff, 0.86],
    [0xffc51d, 1],
    [0x210e21, 1],
  ]);
  assert.equal(right.context.instructions[0], other);
  s.enemies.length = 0;
  draw();
  assert.equal(cue.visible, false);
  assert.equal(paints(left).length, 3);
  assert.equal(marks.children.length, 4);
});

void test('turning a phone refits rampage reach on each side and death retires the whole floor', async (t) => {
  const { s, marks, left, right, layout, draw } = await floor(t);
  const contexts = marks.children.map((part) => part.context);
  for (const context of contexts) assert.equal(context.batchMode, 'batch');
  const wide = fitLayout({
    width: 844,
    height: 390,
    safe: layout.safe,
    dpr: 2,
  });
  s.meter.until = 1;
  const range = REACH * 1.5;
  assert.ok(laneDepth(layout.span, range) > laneDepth(wide.span, range));
  for (const fit of [layout, wide, layout]) {
    draw(fit);
    const edge = range - laneDepth(fit.span, range);
    assert.ok(Math.abs(left.getLocalBounds().minX + edge) < 0.001);
    assert.ok(Math.abs(right.getLocalBounds().maxX - edge) < 0.001);
  }
  s.phase = 'dead';
  draw();
  assert.equal(marks.visible, false);
  s.phase = 'wave';
  s.meter.until = 0;
  draw();
  assert.equal(marks.visible, true);
  assert.equal(right.getLocalBounds().maxX, REACH);
  marks.destroy({ children: true, context: true });
  for (const context of contexts) assert.equal(context.destroyed, true);
});
