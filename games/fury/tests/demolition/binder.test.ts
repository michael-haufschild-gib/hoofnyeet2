import assert from 'node:assert/strict';
import test from 'node:test';
import { demolitionSeam } from '../../src/sim/demolition';
import { isPaintedSprite } from '../support/theatre';
import {
  advanceYard,
  demolitionRing,
  finishYard,
  readYardText,
  yardElement,
} from './ringside';
import { scrapRing } from './target-ring';

type Part = ReturnType<typeof yardElement>;

function opening(ring: Part) {
  const upper = yardElement(ring, 'upper jaw');
  const lower = yardElement(ring, 'lower jaw');
  const a = upper.toGlobal({ x: -32, y: 0 });
  const b = lower.toGlobal({ x: -32, y: 0 });
  assert.deepEqual(upper.getGlobalPosition(), lower.getGlobalPosition());
  return Math.hypot(a.x - b.x, a.y - b.y);
}

for (const level of [75, 195]) {
  void test(`the level ${level} rings spring open on separate breaks and hold their gap after bouncing`, async (t) => {
    const { target, round, strike, elapsed } = await scrapRing(t, level);
    const rings = target.view.getChildrenByLabel('ring', true);
    const [top, bottom] = rings;
    if (!top || !bottom) assert.fail('Missing brass rings');
    assert.equal(rings.length, level === 75 ? 2 : 3);
    const breakAt = (n: number) => {
      while (round.damage < n * demolitionSeam(round)) strike();
    };
    breakAt(1);
    assert.ok(rings.every((part) => part.visible && opening(part) < 1));
    for (const [i, ring] of [top, bottom].entries()) {
      breakAt(i + 2);
      assert.ok(opening(ring) < 1);
      const start = ring.y;
      target.pose(elapsed() + 12);
      const snap = opening(ring);
      assert.ok(snap > 32 && ring.y < start - 10);
      if (i === 0) assert.ok(opening(bottom) < 1);
      target.pose(elapsed() + 230);
      const held = opening(ring);
      assert.ok(held > 24 && held < snap - 4);
      assert.ok(ring.y > -40 && ring.getBounds().maxY <= 12);
    }
    assert.ok(rings.every((part) => opening(part) > 24));
  });
}

void test('reduced motion pops one ring straight to its final opening and does not spring again on a phone turn', async (t) => {
  const r = await demolitionRing(t, 75, null, 'reduced');
  const [first, next] = r.ring.view.getChildrenByLabel('ring', true);
  if (!first || !next) assert.fail('Missing reduced-motion brass');
  while (r.round.damage < 2 * demolitionSeam(r.round)) r.strike();
  r.frame();
  const jaw = yardElement(first, 'upper jaw');
  assert.equal(jaw.rotation, 0.44);
  advanceYard(r, 12);
  r.resize(568, 320, 21, 0, 44);
  assert.equal(jaw.rotation, 0.44);
  assert.ok(opening(next) < 1);
});

// All three lower cells are redacted on the artwork itself. Keep the
// reverse and the closeups on those exact cells, with no overlay to slip.
function sheet(part: Part, column: number) {
  if (!isPaintedSprite(part)) assert.fail('Missing printed page');
  const { x, y, width, height } = part.texture.frame;
  assert.deepEqual([x, y, width, height], [288 * column, 288, 288, 288]);
  assert.equal(part.children.length, 0);
  assert.equal(part.mask, undefined);
  return part.texture;
}

void test('all twenty-eight rotating leaves, giant blackout and two trophy pages use only the permanently obscured cells', async (t) => {
  const r = await demolitionRing(t, 75);
  const view = r.ring.view;
  const leaves = view.getChildrenByLabel('redacted sheet', true);
  const faces = leaves.map((p, i) => sheet(p, i % 3));
  const turned = new Set<Part>();
  const front = new Set<Part>();
  assert.equal(readYardText(view, 'lot'), 'EPSTEIN FILES');
  finishYard(r);
  const [giant] = yardElement(view, 'blackout').children;
  if (!giant) assert.fail('Missing giant blackout');
  assert.equal(sheet(giant, 2), faces[2]);
  for (let i = 0; i < 278; i++) {
    for (const [j, page] of leaves.entries()) {
      if (!page.visible) continue;
      assert.equal(sheet(page, j % 3), faces[j]);
      if (page.scale.x < 0) turned.add(page);
      if (page.scale.x > 0) front.add(page);
    }
    advanceYard(r, 1);
  }
  assert.deepEqual([front.size, turned.size], [28, 28]);
  const caught = yardElement(view, 'prize watch').getChildrenByLabel(
    'flying salvage',
  );
  assert.equal(caught.length, 2);
  for (const trophy of caught) assert.equal(sheet(trophy, 0), faces[0]);
});

void test('the final paperwork reaches both outer lanes in portrait and short landscape without entering the prize clock or header', async (t) => {
  const r = await demolitionRing(t, 75);
  const view = r.ring.view;
  const pages = view.getChildrenByLabel('redacted sheet', true);
  const dial = yardElement(view, 'prize watch');
  const banner = yardElement(view, 'prize plate');
  finishYard(r);
  for (const delta of [56, 79]) {
    advanceYard(r, delta);
    for (const [width, height, bottom, side] of [
      [320, 568, 0, 0],
      [568, 320, 21, 44],
      [568, 320, 0, 0],
      [854, 248, 0, 0],
      [1280, 720, 0, 0],
    ] as const) {
      r.resize(width, height, bottom, 0, side);
      const digits = yardElement(view, 'elapsed').getBounds();
      assert.ok(digits.height >= 40);
      assert.equal(readYardText(view, 'elapsed'), '10.883');
      const top = banner.getBounds().maxY;
      const floor = dial.getBounds().minY;
      let west: number = width;
      let east = 0;
      for (const page of pages) {
        assert.equal(page.visible, true);
        const b = page.getBounds();
        assert.ok(b.minY > top && b.maxY < floor, width + ' vertical bounds');
        assert.ok(
          b.minX >= side && b.maxX <= width - side,
          width + ' safe area',
        );
        if (Math.abs(page.scale.x) < page.scale.y * 0.35) continue;
        west = Math.min(west, b.minX);
        east = Math.max(east, b.maxX);
      }
      const margin = side + (width - 2 * side) * (delta === 56 ? 0.16 : 0.1);
      assert.ok(
        west <= margin && east >= width - margin,
        `${width} wide, leaves ${west}–${east}, outer edge ${margin}`,
      );
    }
  }
});
