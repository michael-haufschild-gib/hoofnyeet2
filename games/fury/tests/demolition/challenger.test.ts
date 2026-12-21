import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEMOLITION_LIMIT,
  demolitionResult,
  demolitionSeam,
} from '../../src/sim/demolition';
import { isPaintedSprite, theatre } from '../support/theatre';
import { advanceYard, demolitionRing, yardElement } from './ringside';
import { scrapRing } from './target-ring';

function hatch(root: Parameters<typeof yardElement>[0]) {
  const bay = yardElement(root, 'cargo bay');
  const upper = yardElement(bay, 'upper hatch');
  const lower = yardElement(bay, 'lower hatch');
  const seat = yardElement(bay, 'duck seat');
  const duck = yardElement(seat, 'flight duck');
  const wing = yardElement(duck, 'right arm');
  const pose = () => [
    upper.scale.y,
    lower.scale.y,
    seat.x,
    seat.y,
    seat.rotation,
    seat.scale.x,
    wing.rotation,
  ];
  return { bay, upper, lower, seat, duck, wing, pose };
}

void test('the first broadside crushes the boosters, the landing folds the nose and the freed pilot outflies the Trabant engine', async (t) => {
  const art = theatre(t, 864, 576);
  const shuttle = await scrapRing(t, 30, art);
  const { target, round, elapsed, strike } = shuttle;
  const nose = yardElement(target.view, 'left panel');
  const jet = yardElement(target.view, 'right panel');
  const fin = yardElement(target.view, 'wing');
  const [big, small] = target.view.getChildrenByLabel('nozzle', true);
  if (!big || !small) assert.fail('Missing boosters');
  const seam = demolitionSeam(round);
  strike();
  assert.equal(target.vault.side, 1);
  assert.ok(-jet.rotation > nose.rotation + 0.04);
  assert.equal(small.visible, false);
  while (round.damage < seam) strike();
  const mount = big.x;
  target.pose(elapsed() + 36);
  assert.ok(big.x > mount + 30);
  assert.equal(small.visible, true);
  for (let i = 0; i < 5; i++) strike();
  assert.equal(target.vault.side, -1);
  assert.ok(nose.rotation > -jet.rotation + 0.04);
  while (round.damage < 2 * seam) strike();
  const joint = fin.x;
  target.pose(elapsed() + 36);
  assert.ok(fin.x > joint + 30 && small.x < 110);
  while (round.damage < 3 * seam) strike();
  const last = small.x;
  target.pose(elapsed() + 36);
  assert.ok(small.x > last + 30);
  const car = await scrapRing(t, 15, art);
  for (const r of [car, shuttle]) {
    while (demolitionResult(r.round) === 'playing') r.strike();
    r.target.pose(r.elapsed() + 420);
  }
  const duck = yardElement(target.view, 'flight duck').getBounds();
  const crank = yardElement(car.target.view, 'loose engine').getBounds();
  assert.ok(duck.width > crank.width + 15);
  assert.ok(duck.minY < crank.minY - 60);
});

for (const level of [30, 150]) {
  void test(`level ${level} pops one hatch, cracks the other and folds both back around the same duck before launch`, async (t) => {
    const { target, round, elapsed, strike } = await scrapRing(t, level);
    const { bay, upper, lower, seat, duck, wing, pose } = hatch(target.view);
    const chassis = yardElement(target.view, 'chassis');
    const seam = demolitionSeam(round);
    assert.equal(bay.parent, chassis);
    assert.equal(seat.visible, false);
    while (round.damage < seam) strike();
    assert.deepEqual([upper.scale.y, lower.scale.y], [1, 1]);
    const at = (age: number) => target.pose(elapsed() + age);
    at(10);
    assert.ok(upper.scale.y < 0.93 && upper.scale.y > 0.3);
    assert.equal(lower.scale.y, 1);
    at(55);
    assert.equal(seat.visible, true);
    assert.ok(upper.scale.y > 0 && upper.scale.y < 0.35);
    assert.equal(lower.scale.y, 1);
    const beak = bay.toLocal({ x: -48, y: -12 }, duck);
    assert.ok(beak.y < -2, 'open beak must clear the closed lower lip');
    const peek = seat.y;
    const first = pose();
    at(55);
    assert.deepEqual(pose(), first);
    while (round.damage < 2 * seam) strike();
    at(14);
    assert.ok(lower.scale.y < 0.9 && lower.scale.y > 0.1);
    at(70);
    assert.ok(upper.scale.y < 0);
    assert.ok(lower.scale.y > 0 && lower.scale.y < 0.4);
    assert.ok(seat.y < peek - 3);
    const shoulder = seat.y;
    const folded = wing.rotation;
    while (round.damage < 3 * seam) strike();
    at(18);
    assert.ok(lower.scale.y < 0 && lower.scale.y > -0.82);
    at(72);
    assert.ok(upper.scale.y < -0.8 && lower.scale.y < -0.75);
    assert.deepEqual([upper.x, upper.y, lower.x, lower.y], [0, -38, 0, 38]);
    const pins = yardElement(bay, 'upper pivots');
    assert.ok(bay.getChildIndex(pins) < bay.getChildIndex(seat));
    assert.ok(seat.y < shoulder - 6);
    assert.notEqual(wing.rotation, folded);
    assert.equal(Math.sign(seat.rotation), level === 30 ? -1 : 1);
    const open = pose();
    at(31);
    at(72);
    assert.deepEqual(pose(), open);
    assert.equal(yardElement(target.view, 'last laugh').visible, false);
    while (demolitionResult(round) === 'playing') strike();
    assert.equal(bay.visible, false);
    assert.equal(duck.parent, yardElement(target.view, 'last laugh'));
    assert.equal(duck.visible, true);
    assert.equal(target.view.getChildrenByLabel('flight duck', true).length, 1);
    const y = duck.y;
    at(24);
    assert.ok(duck.y < y - 34);
  });
}

void test('reduced motion gives each Challenger break one held pose across both phone layouts', async (t) => {
  const r = await demolitionRing(t, 30, null, 'reduced');
  const { seat, duck, pose, wing } = hatch(r.ring.view);
  let previous = pose();
  for (const part of [1, 2, 3]) {
    while (r.round.damage < part * demolitionSeam(r.round)) r.strike();
    r.frame();
    const hit = pose();
    assert.notDeepEqual(hit, previous);
    assert.equal(wing.rotation, 0);
    advanceYard(r, 75);
    for (const [w, h] of [
      [320, 568],
      [568, 320],
    ] as const) {
      r.resize(w, h);
      assert.deepEqual(pose(), hit);
      assert.equal(seat.visible, true);
      const bounds = duck.getBounds();
      assert.ok(bounds.width > 25 && bounds.minX > 0 && bounds.maxX < w);
      assert.ok(bounds.minY > 0 && bounds.maxY < h);
    }
    previous = hit;
  }
});

void test('a last-tick Challenger break opens the hatch without launching a timeout win', async (t) => {
  const { target, round, step, strike } = await scrapRing(t, 30);
  const { seat, upper, duck } = hatch(target.view);
  while (round.damage < demolitionSeam(round) - 2) strike();
  while (round.ticks < DEMOLITION_LIMIT - 1) step();
  step(-1);
  assert.equal(round.jumpedAt, DEMOLITION_LIMIT);
  for (let i = 0; i < 60; i++) step();
  assert.equal(demolitionResult(round), 'timeout');
  assert.ok(upper.scale.y < 0.35);
  assert.equal(seat.visible, true);
  assert.equal(duck.parent, seat);
});

void test('a timed out duck stays docked and the next Challenger starts shut with fresh hatch cuts', async (t) => {
  const art = theatre(t, 864, 576);
  const { target, step, strike, round, cells } = await scrapRing(t, 30, art);
  const { bay, seat, duck, pose } = hatch(target.view);
  const plate = yardElement(bay, 'hatch skin');
  if (!isPaintedSprite(plate)) assert.fail('Missing shuttle plate');
  const cut = plate.texture;
  assert.equal(cut.source, cells[0]?.source);
  while (round.damage < 2 * demolitionSeam(round)) strike();
  while (round.ticks < DEMOLITION_LIMIT) step();
  const stopped = pose();
  for (let i = 0; i < 60; i++) step(-1, 1);
  assert.equal(demolitionResult(round), 'timeout');
  assert.deepEqual(pose(), stopped);
  assert.equal(duck.parent, seat);
  assert.equal(bay.visible, true);
  target.dispose();
  assert.equal(cut.destroyed, true);
  assert.equal(duck.destroyed, true);
  assert.equal(cells[0]?.source.destroyed, false);
  const fresh = await scrapRing(t, 30, art);
  const next = hatch(fresh.target.view);
  assert.equal(next.seat.visible, false);
  assert.deepEqual([next.upper.scale.y, next.lower.scale.y], [1, 1]);
  const car = await scrapRing(t, 15, art);
  assert.equal(car.target.view.getChildByLabel('cargo bay', true), null);
});
