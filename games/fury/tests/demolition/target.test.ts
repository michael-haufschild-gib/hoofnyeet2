import assert from 'node:assert/strict';
import test from 'node:test';
import {
  demolitionDamage,
  demolitionSeam,
  demolitionSide,
  DEMOLITION_FLIGHT,
  DEMOLITION_LIMIT,
} from '../../src/sim/demolition';
import { theatre } from '../support/theatre';
import {
  advanceYard,
  demolitionRing,
  finishYard,
  readYardText,
  yardElement,
} from './ringside';
import { scrapRing } from './target-ring';

void test('both buttons dent the near panel and the first jump reverses the recoil', async (t) => {
  const { target, step, round, strike } = await scrapRing(t, 15);
  const chassis = target.view.getChildByLabel('chassis', true);
  if (!chassis) assert.fail('No shared chassis');
  assert.equal(target.edge, 116);
  step(-1);
  assert.ok(target.edge < 112);
  assert.ok(chassis.x > 2);
  const hit = [target.edge, chassis.x, chassis.rotation];
  target.pose(1);
  assert.deepEqual([target.edge, chassis.x, chassis.rotation], hit);
  for (let i = 0; i < 7; i++) step();
  assert.ok(target.edge > 115);
  step(1);
  assert.ok(chassis.x > 2);
  while (round.jumpedAt === undefined && round.ticks < DEMOLITION_LIMIT)
    strike();
  for (let i = 0; i < DEMOLITION_FLIGHT; i++) step();
  step(-1);
  assert.ok(chassis.x < -2);
});

const finale = [
  'loose engine',
  'flight duck',
  'parachute',
  'inner safe',
  'redacted sheet',
  'lost astronaut',
  'runaway hamster',
  'arcade jackpot',
];

for (const [i, label] of finale.entries()) {
  const level = (i + 1) * 15;
  void test(`a real level ${level} wreck loses its panels in order and animates the ${label} through the first cheer`, async (t) => {
    const { round, target, strike, elapsed, cells } = await scrapRing(t, level);
    const parts = target.view.getChildrenByLabel('left panel', true);
    assert.equal(parts.length, 2);
    const layer = () => parts.map((part) => part.parent?.visible);
    assert.deepEqual(layer(), [true, false]);
    const seam = demolitionSeam(round);
    while (round.damage < seam * 2) strike();
    assert.deepEqual(layer(), [false, true]);
    while (round.damage < demolitionDamage(round)) strike();
    assert.deepEqual(layer(), [false, false]);
    const wreck = target.view.getChildByLabel('wreck', true);
    if (!wreck) assert.fail('No wreck');
    assert.equal(wreck.visible, true);
    const payoff = target.view.getChildrenByLabel(label, true);
    const samples: number[][] = [];
    for (const tick of [32, 96, 152, 210]) {
      target.pose(elapsed() + tick);
      const visible = payoff.filter((piece) => piece.visible);
      assert.ok(visible.length > 0, label);
      samples.push(visible.flatMap((part) => [part.x, part.y, part.rotation]));
    }
    assert.notDeepEqual(samples[0], samples[1]);
    assert.notDeepEqual(samples[2], samples[3]);
    target.dispose();
    assert.equal(target.view.destroyed, true);
    assert.deepEqual(
      cells.map((c) => c.destroyed),
      [false, false, false, false, false, false],
    );
  });
}

for (const [level, label, piece, count, gone, watch] of [
  [30, 'flight duck', 'flying chip', 12, 166, '9.383'],
  [75, 'blackout', 'redacted sheet', 28, 278, '10.883'],
] as const) {
  void test(`the level ${level} ${label} stays in motion behind the same paid watch after the spray expires and until the next intro`, async (t) => {
    const r = await demolitionRing(t, level);
    const phase = () => r.s.phase;
    const view = r.ring.view;
    const clock = yardElement(view, 'elapsed');
    const actor = yardElement(view, label);
    const bits = view.getChildrenByLabel(piece, true);
    const receipts = view.getChildrenByLabel('flying salvage', true);
    assert.equal(bits.length, count);
    assert.equal(receipts.length, 2);
    finishYard(r);
    const stopped = r.round.ticks;
    const dial = yardElement(view, 'prize watch');
    advanceYard(r, gone - 1);
    assert.ok(bits.some((item) => item.visible));
    let age = gone - 1;
    let previous: number[] | undefined;
    for (const at of [gone, 420, 539]) {
      advanceYard(r, at - age);
      age = at;
      assert.equal(phase(), 'demolition');
      assert.equal(r.round.ticks, stopped);
      assert.equal(readYardText(view, 'elapsed'), watch);
      assert.equal(clock.parent, dial);
      assert.equal(clock.visible && dial.visible, true);
      assert.ok(clock.getBounds().height >= 40);
      assert.equal(view.getChildrenByLabel(piece, true).length, count);
      assert.ok(bits.every((item) => !item.visible));
      assert.equal(actor.visible && actor.parent?.visible, true);
      const pose = [actor.x, actor.y, actor.rotation];
      if (previous) assert.notDeepEqual(pose, previous);
      previous = pose;
      for (const part of receipts) {
        assert.equal(part.parent, dial);
        assert.ok(dial.getChildIndex(part) < dial.getChildIndex(clock));
      }
    }
    r.step();
    assert.equal(phase(), 'intro');
    assert.equal(r.s.stop, level);
    assert.equal(r.s.demolition, undefined);
    r.ring.dispose();
    assert.equal(view.destroyed, true);
    assert.ok([...bits, actor, ...receipts].every((item) => item.destroyed));
    assert.equal(r.root.children.length, 3);
    assert.ok(r.root.children.every((item) => item.visible));
    for (let i = 0; i < 2400 && phase() === 'intro'; i++) r.step();
    assert.equal(phase(), 'wave');
    const oldKick = r.s.pony.lastKick.at;
    r.step('L');
    assert.equal(r.s.pony.lastKick.side, -1);
    assert.equal(r.s.pony.lastKick.at, r.s.time);
    assert.ok(r.s.pony.lastKick.at > oldKick);
    assert.equal(r.s.demolition, undefined);
  });
}

void test('each opening chip fan starts inside the painted panel on the kicking hoof, including the high nose and globe', async (t) => {
  const art = theatre(t, 864, 576);
  const bands = [64, 97, 78, 58, 72, 104, 105, 70];
  for (const [i, height] of bands.entries()) {
    const { target, step, round } = await scrapRing(t, 15 * (i + 1), art);
    step(-1);
    const bits = target.view
      .getChildByLabel('spray', true)
      ?.children.filter((piece) => piece.visible);
    if (!bits) assert.fail('No chip pool');
    if (i === 4) {
      assert.equal(bits.length, 0);
      continue;
    }
    assert.ok(bits.length > 0);
    for (const bit of bits) {
      const side = demolitionSide(round);
      assert.equal(bit.x, side * target.contact);
      assert.equal(bit.y, -height - (i === 1 ? 7 : 12) * side);
    }
  }
});
