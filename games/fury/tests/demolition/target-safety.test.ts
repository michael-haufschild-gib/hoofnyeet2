import assert from 'node:assert/strict';
import test from 'node:test';
import { theatre, isPaintedSprite } from '../support/theatre';
import {
  DEMOLITION_LIMIT,
  demolitionResult,
  demolitionSeam,
  demolitionSide,
} from '../../src/sim/demolition';
import { scrapRing } from './target-ring';

void test('all eight toy residents take their own parachute before the foundation falls', async (t) => {
  const { round, strike, target, elapsed, step } = await scrapRing(t, 45);
  const chutes = target.view.getChildrenByLabel('parachute', true);
  const count = () => chutes.filter((c) => c.visible).length;
  assert.equal(chutes.length, 8);
  assert.equal(count(), 0);
  for (const [row, seats] of [3, 6, 8].entries()) {
    while (round.damage < (row + 1) * demolitionSeam(round)) strike();
    for (let i = 0; i < 16; i++) step();
    assert.equal(count(), seats);
    assert.equal(demolitionResult(round), 'playing');
  }
  while (demolitionResult(round) === 'playing') strike();
  target.pose(elapsed() + 100);
  for (const canopy of chutes) {
    assert.equal(canopy.visible, true);
    if (!canopy.parent) assert.fail('Detached parachute');
    assert.ok(canopy.parent.y < -65);
    assert.notEqual(canopy.parent.rotation, canopy.rotation);
  }
});

void test('the binder reuses twenty-eight redacted pages and scatters them across both lanes', async (t) => {
  const { elapsed, target, round, strike, cells } = await scrapRing(t, 75);
  const pages = target.view.getChildrenByLabel('redacted sheet', true);
  assert.equal(pages.length, 28);
  assert.equal(pages.filter((p) => p.visible).length, 0);
  while (demolitionResult(round) === 'playing') strike();
  target.pose(elapsed() + 135);
  const spread = pages.map((p) => p.x);
  assert.ok(Math.min(...spread) < -160);
  assert.ok(Math.max(...spread) > 160);
  const heights = pages.map((p) => p.y);
  assert.ok(Math.max(...heights) - Math.min(...heights) > 95);
  for (const page of pages) {
    assert.equal(page.visible, true);
    if (!isPaintedSprite(page)) assert.fail('Expected an atlas sprite');
    assert.ok(cells.slice(3).includes(page.texture));
  }
  target.pose(elapsed() + 135);
  assert.deepEqual(
    pages.map((p) => p.x),
    spread,
  );
});

void test('a full timeout leaves the box whole and disposal frees only the local joint textures', async (t) => {
  const { target, round, cells, step } = await scrapRing(t, 60);
  for (let i = 0; i < DEMOLITION_LIMIT + 215; i++) step();
  assert.equal(demolitionResult(round), 'timeout');
  assert.equal(target.edge, 116);
  assert.equal(target.view.getChildByLabel('wreck', true)?.visible, false);
  assert.equal(target.view.getChildByLabel('last laugh', true)?.visible, false);
  const panel = target.view.getChildByLabel('left panel', true);
  if (!isPaintedSprite(panel)) assert.fail('Missing box joint');
  const slice = panel.texture;
  assert.equal(slice.source, cells[0]?.source);
  target.dispose();
  assert.equal(slice.destroyed, true);
  assert.equal(cells[0]?.source.destroyed, false);
});

void test('paired kicks keep every target and its rebuild clear of the header and planted at floor height', async (t) => {
  const art = theatre(t, 864, 576);
  for (let level = 15; level <= 240; level += 15) {
    const { elapsed, step, round, target } = await scrapRing(t, level, art);
    let high = 0;
    let wide = 0;
    let low = 0;
    while (elapsed() - round.ticks < 215 && elapsed() <= DEMOLITION_LIMIT) {
      if (elapsed() % 9 === 0) step(-1, 1);
      else step();
      const bounds = target.view.getBounds();
      high = Math.min(high, bounds.minY);
      wide = Math.max(wide, Math.abs(bounds.minX), bounds.maxX);
      low = Math.max(low, bounds.maxY);
    }
    assert.equal(demolitionResult(round), 'wrecked');
    assert.ok(high >= -300, round.target);
    assert.ok(wide <= 290, round.target);
    assert.ok(low <= 12, round.target);
  }
});

void test('even a paired kick leaves two short sparks tied to the moving contact points while the panels bend', async (t) => {
  const art = theatre(t, 864, 576);
  for (let level = 15; level <= 120; level += 15) {
    const { elapsed, step, target, round } = await scrapRing(t, level, art);
    const left = target.view.getChildByLabel('hoof sparks', true);
    const right = target.view.getChildByLabel('yeet sparks', true);
    if (!left || !right) assert.fail('Missing impact pair');
    assert.deepEqual([left.visible, right.visible], [false, false]);
    step(-1, 1);
    const side = demolitionSide(round);
    const reach = target.contact;
    const split = round.target === 'challenger' ? 7 : 12;
    const contact = side * reach;
    assert.deepEqual([left.x, right.x], [contact, contact]);
    assert.equal(left.y, -target.vault.belt - split * side);
    assert.equal(right.y, -target.vault.belt + split * side);
    assert.deepEqual([left.visible, right.visible], [true, true]);
    const first = left.getBounds().width;
    for (let i = 0; i < 6; i++) step();
    const pressedX = side * target.contact;
    assert.notEqual(pressedX, contact);
    assert.deepEqual([left.x, right.x], [pressedX, pressedX]);
    assert.ok(left.getBounds().width > first);
    const pressed = left.getBounds().width;
    target.pose(elapsed());
    assert.equal(left.getBounds().width, pressed);
    for (let i = 0; i < 20; i++) step();
    assert.deepEqual([left.visible, right.visible], [false, false]);
  }
});

void test('the redacted sheets clear both ends of the binder while Buttercup is still rearing', async (t) => {
  const { elapsed, target, round, strike } = await scrapRing(t, 75);
  while (demolitionResult(round) === 'playing') strike();
  target.pose(elapsed() + 56);
  const pages = target.view.getChildrenByLabel('redacted sheet', true);
  for (const side of [-1, 1]) {
    const visible = pages.filter(
      (p) => p.visible && side * p.x > 130 && p.y < -151,
    );
    assert.ok(
      visible.length >= 2,
      'pages outside ' + side + ' edge at the first cheer',
    );
  }
});
