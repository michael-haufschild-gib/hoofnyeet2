import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { slay, unseat } from '../../src/sim/combat/slay';
import { createFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { Banner } from '../../src/view/banner';
import { Popups } from '../../src/view/popups';
import { fitLayout } from '../../src/view/stage';
import { playFury } from '../support/fury-bot';
import { letteringCanvas } from '../support/lettering';
import { marchingSheep } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';

function view(width: number, height: number, inset = 0, bottom = 0) {
  return fitLayout({
    width,
    height,
    dpr: 2,
    safe: { left: inset, top: 0, right: inset, bottom },
  });
}

function till(t: TestContext) {
  letteringCanvas(t);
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
  popups.update(1 / 60, view(390, 844), 'below');
  assert.deepEqual([s.tally.score, s.tally.coins, s.tally.kills], [800, 12, 4]);
  assert.deepEqual(words(), ['+800', '+12 ●']);
});

void test('ten identical prizes inside one print interval settle to ten and leave the opposite hoof untouched', (t) => {
  const { popups, words, layer } = till(t);
  const layout = view(844, 390);
  popups.award({ type: 'coins', x: 1, y: 0, n: 7 });
  for (let i = 0; i < 10; i++) {
    popups.award({ type: 'coins', x: -1, y: 0, n: 1 });
    popups.update(1 / 60, layout, 'below');
    assert.deepEqual(words(), ['+7 ●', '+1 ●']);
  }
  popups.update(0.2, layout, 'below');
  assert.deepEqual(words(), ['+7 ●', '+10 ●']);
  popups.update(0.9, layout, 'below');
  assert.deepEqual(words(), []);
  popups.award({ type: 'coins', x: -1, y: 0, n: 3 });
  popups.update(0, layout, 'below');
  assert.deepEqual(words(), ['+3 ●']);
  assert.equal(layer.children.length, 2);
});

void test('80 prizes on either phone layout produce five readings with the last 19 in a fresh pot', (t) => {
  for (const layout of [view(390, 844), view(844, 390)]) {
    const { popups, words } = till(t);
    const readings: string[] = [];
    for (let frame = 0; frame < 100; frame++) {
      if (frame < 80) popups.award({ type: 'coins', x: -50, y: 0, n: 1 });
      popups.update(1 / 60, layout, 'below');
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
    popups.update(1 / 60, layout, 'below');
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
      popups.update(1 / 60, layout, 'below');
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
  popups.update(1 / 60, small, 'below', 1);
  assert.deepEqual(words(), ['+7 ●']);
  for (let i = 0; i < 80; i++) {
    if (i === 50) popups.award({ type: 'coins', n: 22, x: 135, y: -57 });
    popups.update(1 / 60, i < 48 ? small : wide, 'below', 1);
  }
  assert.deepEqual(words(), []);
  popups.update(1 / 60, wide, 'below', 0);
  assert.deepEqual(words(), ['NEW TRACK RECORD', '+35 ●']);
  clear();
  popups.update(0.44, wide, 'wave', 0);
  assert.deepEqual(words(), ['+35 ●']);
});

function score(popups: Popups, side: -1 | 1, points: number) {
  popups.award({
    type: 'scatter',
    clean: true,
    cause: 'kick',
    count: 2,
    uid: 1,
    side,
    x: side * 62,
    y: 0,
    points,
  });
}

void test('a returned tomato at 568×320 prints +170 and PERFECT above the Pianomancer through the entire lift', (t) => {
  const { popups, visible, clear, words } = till(t);
  const layout = view(568, 320);
  const { board, ground, zoom, cx } = layout;
  const resume = { ...createFury({ seed: 11 }).checkpoint, stop: 2 };
  const s = createFury({ seed: 11, resume });
  playFury(s, () => s.phase === 'boss', 30);
  const host = s.enemies[0];
  if (host?.actor !== 'piano') throw new Error('No Pianomancer');
  const volley = playFury(s, () => host.hp < host.maxHp, 30);
  for (const ev of [...volley, ...s.events]) {
    if (ev.type === 'kill' && ev.actor === 'tomato') popups.award(ev);
    if (ev.type === 'hit' && ev.kind === 'shot' && ev.grade === 'perfect')
      popups.show('PERFECT', cx + ev.side * 62 * zoom, ground - 269 * zoom, {
        size: 21.6,
      });
  }
  for (let tick = 0; tick < 40; tick++) {
    popups.update(1 / 60, layout, 'boss');
    assert.deepEqual(words(), ['PERFECT', '+170']);
    clear();
    for (const child of visible()) {
      const b = child.getBounds();
      assert.ok(b.maxY <= ground - 252 * zoom, `Type reached y=${b.maxY}`);
      assert.ok(b.minY >= board.numbersY + 15 * layout.ui);
      assert.ok(b.minX > board.left + board.bout.flank && b.maxX < cx);
      if (tick === 5) assert.ok(b.height > 13);
    }
  }
});

void test('two hits flank The Boot across a phone turn with both grades, scores and purses intact', (t) => {
  const { popups, visible, words, clear } = till(t);
  const s = createFury({ seed: 11 });
  s.phase = 'boss';
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  banner.show({ title: 'THE BOOT', sub: 'SIZE NINE HUNDRED' });
  popups.show('GOOD', 61, 216, { size: 16 });
  popups.show('PERFECT', 194, 182, { size: 19.44 });
  for (const side of [-1, 1] as const) {
    score(popups, side, side < 0 ? 470 : 480);
    popups.award({ type: 'coins', x: side * 62, y: 0, n: side < 0 ? 1 : 2 });
  }
  for (const layout of [
    view(320, 568),
    view(568, 320),
    view(568, 320, 44, 21),
    view(390, 844),
    view(844, 390, 47, 21),
  ]) {
    const { board, sky, cx } = layout;
    for (let frame = 0; frame < 8; frame++) {
      banner.update(s, layout, 1 / 60);
      popups.update(1 / 60, layout, banner.room(s));
      const card = banner.view.getBounds();
      assert.deepEqual(words(), [
        'GOOD',
        'PERFECT',
        '+470',
        '+1 ●',
        '+480',
        '+2 ●',
      ]);
      clear();
      for (const [index, child] of visible().entries()) {
        const bounds = child.getBounds();
        assert.ok(
          bounds.minY >= sky.bout.top && bounds.maxY <= sky.bout.bottom,
        );
        if (index === 0 || index === 2 || index === 3) {
          assert.ok(bounds.maxX < Math.min(cx, card.minX));
          if (board.split)
            assert.ok(bounds.minX > board.left + board.bout.flank);
        } else {
          assert.ok(bounds.minX > Math.max(cx, card.maxX));
          if (board.split)
            assert.ok(bounds.maxX < board.bout.right - board.bout.flank);
        }
      }
    }
  }
});

void test('the opening hides a live ticket and the last hit lets the stage fade it before the verdict', (t) => {
  const { popups, layer } = till(t);
  const layout = view(320, 568);
  popups.show('461 KM/H\nTICKET ISSUED', 65, 160, { span: 1.7 });
  score(popups, 1, 180);
  const { s, host } = bossBout(2);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  popups.update(0, layout, 'wave');
  assert.equal(layer.visible, true);
  banner.show({ title: 'BOSS!', billing: 1 });
  banner.update(s, layout, 1 / 60);
  popups.update(1 / 60, layout, banner.room(s));
  assert.equal(layer.visible, false);
  host.hp--;
  banner.update(s, layout, 1 / 60);
  popups.update(1 / 60, layout, banner.room(s));
  assert.equal(layer.visible, true);
  const places = layer.children.map((child) => child.x);
  s.phase = 'clear';
  popups.update(1 / 60, layout, banner.room(s));
  assert.equal(layer.visible, true);
  assert.deepEqual(
    layer.children.map((child) => child.x),
    places,
  );
  banner.show({ title: 'YEETED!' });
  banner.update(s, layout, 1 / 60);
  popups.update(1 / 60, layout, banner.room(s));
  assert.equal(layer.visible, false);
});

void test('the Widow and the Dove clear the idle centre while fresh grades beat a ticket and blast on a short screen', (t) => {
  const { popups, words, visible, clear } = till(t);
  const layout = view(568, 320);
  const { cx, zoom, lane, sky } = layout;
  popups.show('392 KM/H\nPOINTS ON YOUR HOOF', 440, lane, { span: 1.7 });
  popups.update(0.12, layout, 'boss');
  popups.show('WHOA.', cx - 175 * zoom, lane);
  popups.show('PERFECT', cx + 155 * zoom, lane);
  popups.show('BOOM', cx + 161 * zoom, lane);
  score(popups, 1, 430);
  popups.update(0.11, layout, 'boss');
  assert.deepEqual(words(), ['WHOA.', 'PERFECT', '+430']);
  clear();
  for (const word of visible()) {
    const b = word.getBounds();
    assert.ok(b.minX >= sky.bout.left && b.maxX <= sky.bout.right);
    assert.ok(b.height > 13);
  }
});

void test('when the Auto card fades on the notched phone the same grade and coin hold their place until spent', (t) => {
  const { popups, visible, clear } = till(t);
  const layout = view(568, 320, 44, 21);
  popups.show('PERFECT', 180, 154);
  score(popups, -1, 470);
  popups.award({ type: 'coins', x: -62, y: 0, n: 1 });
  popups.update(0.1, layout, 'wings');
  const before = visible().map((label) => label.x);
  popups.update(1 / 60, layout, 'boss');
  assert.deepEqual(
    visible().map((label) => label.x),
    before,
  );
  for (const label of visible()) assert.ok(label.getBounds().height > 10);
  clear();
  popups.update(0.9, layout, 'boss');
  popups.show('PERFECT', 180, 154);
  popups.update(0.1, layout, 'boss');
  assert.equal(visible().length, 1);
  for (const label of visible()) assert.ok(label.x > layout.sky.bout.left);
});
