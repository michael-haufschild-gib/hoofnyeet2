import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { random } from '../../../../packages/core/src/index';
import { placeEnemy } from '../../src/sim/combat/paths';
import { createFury } from '../../src/sim/sim';
import { REACH, STRIKE } from '../../src/sim/tuning';
import { Pads } from '../../src/view/pads';
import { laneDepth } from '../../src/view/players/runway';
import { fitLayout } from '../../src/view/stage';
import { marchingSheep, playButtons } from '../combat/entrants';
import { posterLines } from '../support/lettering';
import { standsLayout } from './stand-fixture';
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
  return { s, pads, marks, left, cue, right, far, layout, draw };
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

function legends(pads: Pads) {
  return pads.view.children
    .slice(0, 2)
    .map((key) =>
      posterLines(key.children.at(-1)?.children ?? []).map((line) => line.text),
    );
}

void test('the next tin hat calls WAIT beside its own hoof and restores the gold drive on a clean beat', async (t) => {
  const { s, pads, draw, left } = await floor(t);
  s.stop = 27;
  s.time = 0.26;
  const tin = marchingSheep(s, 0.65, -1);
  tin.hard = true;
  const clean = [['HOOF'], ['YEET']];
  for (const layout of [
    standsLayout(320, 568),
    standsLayout(568, 320),
    standsLayout(1280, 720),
  ]) {
    draw(layout);
    assert.deepEqual(legends(pads), [['WAIT', 'HOOF'], ['YEET']]);
    const west = pads.view.children[0]?.children.at(-1);
    const hat = west?.getChildByLabel('tin warning');
    if (!hat || !west) throw new Error('Missing tin warning');
    assert.equal(hat.visible, true);
    const bounds = hat.getBounds();
    const word = posterLines(west.children)[1]?.getBounds();
    if (!word) throw new Error('Missing hoof');
    assert.ok(bounds.maxX <= word.minX);
    assert.ok(bounds.minX >= layout.pads.L.x);
    assert.ok(bounds.height >= 15);
  }
  s.time = tin.at;
  placeEnemy(tin, s.time);
  s.pony.scuffedUntil = { [-1]: 0.57 };
  draw();
  assert.deepEqual(legends(pads), [['×2', 'HOOF'], ['YEET']]);
  assert.deepEqual(paints(left)[1], [0xfff3a0, 0.7]);
  s.time += 0.03;
  placeEnemy(tin, s.time);
  draw();
  assert.deepEqual(legends(pads), clean);
  assert.deepEqual(paints(left)[1], [0xffc51d, 0.7]);
});

void test('the helmet cue yields to an earlier body, both guns, Rampage, a live special and the boss but still calls out a marked escort', async (t) => {
  const { s, pads, draw } = await floor(t);
  s.stop = 24;
  const tin = marchingSheep(s, 0.75, 1);
  tin.hard = true;
  const clean = [['HOOF'], ['YEET']];
  const wait = [['HOOF'], ['WAIT', 'YEET']];
  marchingSheep(s, 0.46, 1);
  draw();
  assert.deepEqual(legends(pads), clean);
  s.enemies.pop();
  draw();
  assert.deepEqual(legends(pads), wait);
  for (const weapon of ['chipper', 'nuke'] as const) {
    s.meter.weapon = weapon;
    s.meter.armed = true;
    draw();
    assert.deepEqual(legends(pads), clean);
  }
  s.meter.armed = false;
  s.meter.until = 2;
  draw();
  assert.deepEqual(legends(pads), clean);
  s.meter.until = 0;
  s.meter.special = { id: 'dung', atHit: 5, startTick: 0, caught: [] };
  draw();
  assert.deepEqual(legends(pads), clean);
  delete s.meter.special;
  s.phase = 'boss';
  draw();
  assert.deepEqual(legends(pads), wait);
  tin.kind = 'boss';
  draw();
  assert.deepEqual(legends(pads), clean);
  tin.kind = 'grunt';
  s.phase = 'lull';
  draw();
  assert.deepEqual(legends(pads), clean);
  s.phase = 'wave';
  s.stop = 23;
  draw();
  assert.deepEqual(legends(pads), clean);
});

void test('a charged drive hides the doomed helmet while a scuffed drive leaves the opposite WAIT in place', async (t) => {
  const { s, pads, draw } = await floor(t);
  s.stop = 24;
  s.pony.scuffedUntil = { [-1]: 0.3 };
  marchingSheep(s, 0, 1);
  marchingSheep(s, 0, -1);
  const right = marchingSheep(s, 0.52, 1);
  const left = marchingSheep(s, 0.52, -1);
  right.hard = true;
  left.hard = true;
  const out = playButtons(s, 'R', 'L');
  assert.deepEqual(
    s.missiles.map((m) => [m.side, m.big]),
    [
      [1, true],
      [-1, false],
    ],
  );
  for (let i = 0; i < 11; i++) {
    draw();
    assert.deepEqual(legends(pads), [['WAIT', 'HOOF'], ['YEET']]);
    out.push(...playButtons(s));
  }
  assert.equal(
    out.filter((e) => e.type === 'kill').find((e) => e.cause === 'drive')?.uid,
    right.uid,
  );
  assert.equal(out.find((e) => e.type === 'clang')?.uid, left.uid);
});

void test('a rolling AUTO clears just its own warning until its last pass', async (t) => {
  const { s, pads, draw } = await floor(t);
  s.stop = 24;
  marchingSheep(s, 0, 1);
  for (const side of [-1, 1] as const) {
    const one = marchingSheep(s, 0.8, side);
    one.hard = true;
    one.v = 460;
    placeEnemy(one, s.time);
  }
  s.meter.weapon = 'chipper';
  s.meter.armed = true;
  playButtons(s, 'R');
  assert.equal(s.meter.sweep.side, 1);
  draw();
  assert.deepEqual(legends(pads), [['WAIT', 'HOOF'], ['YEET']]);
  s.meter.sweep.until = s.time;
  draw();
  assert.deepEqual(legends(pads), [
    ['WAIT', 'HOOF'],
    ['WAIT', 'YEET'],
  ]);
});

void test('a one-tick warning on both sides keeps HOOF and YEET in place through safe insets and phone turns', async (t) => {
  const { s, pads, draw } = await floor(t);
  s.stop = 29;
  const pair = [marchingSheep(s, 0.75, -1), marchingSheep(s, 0.75, 1)];
  for (const side of [-1, 1] as const) {
    const runner = marchingSheep(s, 2.6, side);
    runner.kind = 'runner';
  }
  const keys = pads.view.children.slice(0, 2).map((view) => {
    const face = view.children.at(-1);
    const hat = face?.getChildByLabel('tin warning');
    if (!face || !hat) throw new Error('Missing cap');
    return { face, hat };
  });
  for (const layout of [
    standsLayout(320, 568),
    fitLayout({
      width: 320,
      height: 480,
      dpr: 2,
      safe: { left: 0, right: 0, top: 0, bottom: 34 },
    }),
    fitLayout({
      width: 568,
      height: 320,
      dpr: 2,
      safe: { left: 44, right: 44, top: 0, bottom: 21 },
    }),
    standsLayout(1280, 720),
  ]) {
    draw(layout);
    const verbs = keys.map(({ face }) =>
      posterLines(face.children)[0]?.getBounds().rectangle.clone(),
    );
    for (const hat of pair) hat.hard = true;
    draw(layout);
    assert.deepEqual(legends(pads), [
      ['WAIT', 'HOOF'],
      ['WAIT', 'YEET'],
    ]);
    for (const [i, { face, hat }] of keys.entries()) {
      const [wait, verb] = posterLines(face.children);
      if (!wait || !verb) throw new Error('Missing kick or caution');
      assert.deepEqual(verb.getBounds().rectangle, verbs[i]);
      const b = wait.getBounds();
      const cap = hat.getBounds();
      const key = i === 0 ? layout.pads.L : layout.pads.R;
      assert.equal(hat.visible, true);
      assert.ok(cap.height >= 15);
      const flags = pads.view.getChildByLabel('approach warnings');
      if (!flags) throw new Error('Missing warnings');
      assert.ok(flags.getBounds().maxY <= cap.minY);
      assert.ok(b.height >= 10);
      assert.ok(cap.maxY <= b.minY);
      assert.ok(b.minX >= key.x && b.maxX <= key.x + key.w);
      assert.ok(b.maxY <= key.y + key.h);
      const v = verb.getBounds();
      if (i === 0) assert.ok(Math.max(cap.maxX, b.maxX) < v.minX);
      else assert.ok(Math.min(cap.minX, b.minX) > v.maxX);
    }
    for (const hat of pair) hat.hard = false;
    draw(layout);
    assert.deepEqual(legends(pads), [['HOOF'], ['YEET']]);
    assert.deepEqual(
      keys.map(
        ({ face }) => posterLines(face.children)[0]?.getBounds().rectangle,
      ),
      verbs,
    );
  }
});

void test('an overtime helmet turns WAIT into a two-tap cue and yields the slot to the arrow after one clang', async (t) => {
  const { s, pads, draw, left } = await floor(t);
  s.stop = 36;
  const tin = marchingSheep(s, 0.42, -1);
  tin.hard = true;
  playButtons(s, 'L');
  draw();
  assert.deepEqual(legends(pads), [['WAIT', 'HOOF'], ['YEET']]);
  while (s.step < 48) playButtons(s);
  for (const width of [320, 568, 1280]) {
    draw(standsLayout(width, width === 320 ? 568 : 320));
    assert.deepEqual(legends(pads), [['×2', 'HOOF'], ['YEET']]);
    assert.deepEqual(paints(left)[1], [0xfff3a0, 0.7]);
  }
  const out = playButtons(s, 'L');
  assert.equal(out.find((e) => e.type === 'clang')?.uid, tin.uid);
  draw();
  assert.deepEqual(legends(pads), [['HOOF'], ['YEET']]);
});
