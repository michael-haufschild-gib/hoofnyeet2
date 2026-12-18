import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { slay, unseat } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { Popups } from '../../src/view/popups';
import { fitLayout } from '../../src/view/stage';
import { marchingSheep } from '../combat/entrants';

function view(width: number, height: number) {
  return fitLayout({
    width,
    height,
    dpr: 2,
    safe: { left: 0, top: 0, right: 0, bottom: 0 },
  });
}

function till(t: TestContext) {
  // Only the canvas is absent in node. Pixi measures and places the real labels.
  if (!('CanvasRenderingContext2D' in globalThis)) {
    Object.defineProperty(globalThis, 'CanvasRenderingContext2D', {
      configurable: true,
      value: { prototype: {} },
    });
    t.after(() => {
      Reflect.deleteProperty(globalThis, 'CanvasRenderingContext2D');
    });
  }
  if (!('document' in globalThis)) {
    const measureText = (text: string) => ({
      width: text.length * 23,
      actualBoundingBoxAscent: 32,
      actualBoundingBoxDescent: 8,
    });
    const createElement = () => ({ getContext: () => ({ measureText }) });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { createElement },
    });
    t.after(() => {
      Reflect.deleteProperty(globalThis, 'document');
    });
  }
  const layer = new Litter().view;
  const popups = new Popups(layer);
  const visible = () => layer.children.filter((child) => child.visible);
  const words = () =>
    visible().flatMap((child) =>
      'text' in child && typeof child.text === 'string' ? [child.text] : [],
    );
  t.after(() => layer.destroy({ children: true }));
  function clear() {
    const rects = visible().map((node) => node.getBounds());
    for (const [index, a] of rects.entries())
      for (const b of rects.slice(index + 1))
        assert.ok(
          a.minX >= b.maxX ||
            a.maxX <= b.minX ||
            a.maxY <= b.minY ||
            a.minY >= b.maxY,
        );
  }
  return { layer, popups, visible, words, clear };
}

void test('a clean three-rider hit shows the mount and passengers in one sum and pays the purse once', (t) => {
  const { popups, words } = till(t);
  const s = createFury({ seed: 11 });
  const e = marchingSheep(s, 2, -1);
  e.x = -100;
  e.riders = 3;
  unseat(s, e, 'kick', true);
  slay(s, e, 'kick', 'perfect');
  for (const ev of s.events)
    if (ev.type === 'kill' || ev.type === 'scatter' || ev.type === 'coins')
      popups.award(ev);
  popups.update(1 / 60, view(390, 844), true);
  assert.deepEqual([s.tally.score, s.tally.coins, s.tally.kills], [800, 12, 4]);
  assert.deepEqual(words(), ['+800', '+12 ●']);
});

void test('ten identical prizes inside one print interval settle to ten and leave the opposite hoof untouched', (t) => {
  const { popups, words, layer } = till(t);
  const layout = view(844, 390);
  popups.award({ type: 'coins', x: 1, y: 0, n: 7 });
  for (let i = 0; i < 10; i++) {
    popups.award({ type: 'coins', x: -1, y: 0, n: 1 });
    popups.update(1 / 60, layout, true);
    assert.deepEqual(words(), ['+7 ●', '+1 ●']);
  }
  popups.update(0.2, layout, true);
  assert.deepEqual(words(), ['+7 ●', '+10 ●']);
  popups.update(0.9, layout, true);
  assert.deepEqual(words(), []);
  popups.award({ type: 'coins', x: -1, y: 0, n: 3 });
  popups.update(0, layout, true);
  assert.deepEqual(words(), ['+3 ●']);
  assert.equal(layer.children.length, 2);
});

void test('80 prizes on either phone layout produce five readings with the last 19 in a fresh pot', (t) => {
  for (const layout of [view(390, 844), view(844, 390)]) {
    const { popups, words } = till(t);
    const readings: string[] = [];
    for (let frame = 0; frame < 100; frame++) {
      if (frame < 80) popups.award({ type: 'coins', x: -50, y: 0, n: 1 });
      popups.update(1 / 60, layout, true);
      const [value] = words();
      if (value && value !== readings.at(-1)) readings.push(value);
    }
    assert.deepEqual(readings, ['+1 ●', '+21 ●', '+41 ●', '+61 ●', '+19 ●']);
  }
});

void test('rotating mid-payout keeps two purses and their scores outside the sign, face, controls and headline', (t) => {
  const { popups, visible } = till(t);
  for (const side of [-1, 1] as const) {
    const x = side * 123;
    popups.award({ type: 'coins', n: 115, x, y: 0 });
    popups.award({
      type: 'scatter',
      uid: 1,
      side,
      x,
      y: 0,
      clean: true,
      cause: 'kick',
      count: 4,
      points: 10810,
    });
  }
  for (const layout of [
    view(390, 844),
    view(844, 390),
    view(320, 568),
    view(568, 320),
  ]) {
    popups.update(1 / 60, layout, true);
    const { board, sky, cx } = layout;
    assert.equal(visible().length, 4);
    const rects = visible().map((node) => node.getBounds());
    for (const [i, a] of rects.entries()) {
      assert.ok(a.minY > Math.max(board.bottom, sky.bottom));
      assert.ok(a.maxY < layout.pads.L.y);
      assert.ok(a.minX >= cx + sky.gap || a.maxX <= cx - sky.gap);
      assert.ok(
        a.minX >= board.left + 179 * sky.signScale ||
          a.maxY <= sky.signTop - 4 * sky.signScale ||
          a.minY >= sky.signTop + 106 * sky.signScale,
      );
      for (const b of rects.slice(i + 1))
        assert.ok(a.minX >= b.maxX || a.maxX <= b.minX);
    }
  }
});

void test('a second perfect through a blast keeps the rider cry and ticket separate at every point of their lift', (t) => {
  for (const layout of [view(390, 844), view(844, 390)]) {
    const { popups, clear, words } = till(t);
    const x = layout.cx + 35;
    const y = layout.lane;
    popups.show('PERFECT', x, y);
    popups.show('461 KM/H\nTICKET ISSUED', x, y);
    popups.show('BOOM', x, y);
    popups.show('FLOCK OFF!', x, y);
    for (let i = 0; i < 39; i++) {
      if (i === 4) popups.award({ type: 'coins', x: 35, y: 0, n: 17 });
      if (i === 7) popups.show('FLOCK OFF!', x, y);
      if (i === 18) popups.show('PERFECT', x, y);
      popups.update(1 / 60, layout, true);
      clear();
    }
    assert.deepEqual(words(), [
      'PERFECT',
      '461 KM/H\nTICKET ISSUED',
      'BOOM',
      'FLOCK OFF!',
      '+17 ●',
    ]);
  }
});

void test('the black hole banks its lane and pays on collapse without covering the disc or hiding an opposite hit', (t) => {
  const { popups, words, clear } = till(t);
  const small = view(390, 844);
  const wide = view(844, 390);
  popups.show('NEW TRACK RECORD', 315, 300, { span: 1.7 });
  popups.award({ type: 'coins', n: 13, x: 160, y: -45 });
  popups.award({ type: 'coins', n: 7, x: -160, y: -45 });
  popups.update(1 / 60, small, true, 1);
  assert.deepEqual(words(), ['+7 ●']);
  for (let i = 0; i < 80; i++) {
    if (i === 50) popups.award({ type: 'coins', n: 22, x: 135, y: -57 });
    popups.update(1 / 60, i < 48 ? small : wide, true, 1);
  }
  assert.deepEqual(words(), []);
  popups.update(1 / 60, wide, true, 0);
  assert.deepEqual(words(), ['NEW TRACK RECORD', '+35 ●']);
  clear();
  popups.update(0.44, wide, false, 0);
  assert.deepEqual(words(), ['+35 ●']);
});
