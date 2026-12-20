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
  void test(`a real level ${level} wreck loses its panels in order and keeps the ${label} on stage until the exit`, async (t) => {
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
