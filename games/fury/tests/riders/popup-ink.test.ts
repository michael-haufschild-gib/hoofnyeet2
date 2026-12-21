import assert from 'node:assert/strict';
import test from 'node:test';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { advanceFuryStop } from '../../src/sim/fresh';
import { createFury } from '../../src/sim/sim';
import { costumePath } from '../../src/view/players/program';
import { STEP } from '../../src/sim/tuning';
import { SPECIALS } from '../../src/content/specials';
import { FOOTWORK_BILL } from '../../src/content/footwork';
import { ringsideAt } from '../../src/content/ringside';
import { SafetySign } from '../../src/view/arena/sign';
import { Evidence } from '../../src/view/arena/evidence';
import { Banner } from '../../src/view/banner';
import { Hud } from '../../src/view/hud';
import { SpecialPad } from '../../src/view/controls/special-pad';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { theatre } from '../support/theatre';
import { Litter } from '../../src/view/arena/litter';
import { FURY_LETTERS, ringLettering } from '../../src/view/controls/print';
import { Popups } from '../../src/view/popups';
import { fitLayout } from '../../src/view/stage';
import { letteringCanvas, posterLines } from '../support/lettering';

function printed(child: object) {
  return 'renderPipeId' in child && child.renderPipeId === 'bitmapText';
}

function phone(width: number, height: number, dpr: number) {
  return fitLayout({
    width,
    height,
    dpr,
    safe: { top: 0, right: 0, bottom: 0, left: 0 },
  });
}

void test('Meat Copter hits, coins and a two-line speed ticket reuse the warm letters through a turn', (t) => {
  const { drawn, ink } = letteringCanvas(t);
  const layer = new Litter().view;
  const popups = new Popups(layer);
  t.after(() => {
    layer.destroy({ children: true });
  });
  const award = (points: number) =>
    popups.award({
      type: 'scatter',
      uid: 1,
      count: 2,
      clean: true,
      cause: 'kick',
      side: 1,
      x: 62,
      y: 0,
      points,
    });
  const initial = ink.bytes();
  assert.ok(drawn.includes('●') && drawn.includes('+') && drawn.includes('!'));
  // Even a missing line break would make Pixi update the page on first use.
  assert.ok(FURY_LETTERS.chars?.includes('\n'));
  drawn.length = 0;
  const portrait = phone(390, 844, 3);
  popups.show('MINCED!', 250, 278, { color: 0xffe066, size: 27 });
  award(210);
  popups.award({ type: 'coins', x: 62, y: 0, n: 1 });
  popups.update(1 / 60, portrait, 'below');
  const lines = () => posterLines(layer.children);
  assert.deepEqual(
    lines().map((node) => [
      node.text,
      'renderPipeId' in node && node.renderPipeId,
      node.tint,
    ]),
    [
      ['MINCED!', 'bitmapText', 0xffe066],
      ['+210', 'bitmapText', 0xffffff],
      ['+1 ●', 'bitmapText', 0xffd75a],
    ],
  );
  const [hit] = lines();
  if (!hit) throw new Error('Missing Meat Copter verdict');
  const start = hit.y;
  popups.update(0.1, portrait, 'below');
  assert.equal(hit.rotation, -0.05);
  assert.ok(hit.y < start);
  award(350);
  popups.show('402 KM/H\nSMILE!', 55, 230, { size: 19, span: 1.7 });
  popups.update(0.24, portrait, 'below');
  const landscape = phone(568, 320, 1);
  popups.update(1 / 60, landscape, 'below');
  assert.deepEqual(
    lines().map((node) => node.text),
    ['MINCED!', '+560', '+1 ●', '402 KM/H\nSMILE!'],
  );
  const boxes = lines().map((node) => node.getBounds());
  for (const [i, a] of boxes.entries()) {
    assert.ok(a.minX >= 0 && a.maxX <= 568 && a.maxY < landscape.pads.L.y);
    for (const b of boxes.slice(i + 1))
      assert.ok(
        a.maxX <= b.minX ||
          b.maxX <= a.minX ||
          a.maxY <= b.minY ||
          b.maxY <= a.minY,
      );
  }
  popups.update(0.4, landscape, 'below');
  for (const word of ['KRAK!', 'SPLAT!', 'FRIED!', 'PERFECT', '$49 AN EGG']) {
    popups.show(word, 390, 120);
    popups.update(1 / 60, landscape, 'below');
    assert.equal(hit.text, word);
    popups.update(0.76, landscape, 'below');
  }
  assert.equal(layer.children.length, 4);
  assert.equal(ink.bytes(), initial);
  assert.deepEqual(drawn, []);
});

void test('a full charge, live special and changing totals share the same glyphs across rotation', async (t) => {
  const { drawn } = letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  const pad = new SpecialPad(art);
  const hud = new Hud(art);
  t.after(() => {
    pad.view.destroy({ children: true });
    hud.view.destroy({ children: true });
  });
  const s = chargedWave(2);
  marchingSheep(s, 0.6, -1);
  const portrait = phone(320, 568, 2);
  const short = phone(568, 320, 1);
  const top = pad.view.children.at(-1);
  if (!top) throw new Error('Missing SPECIAL key');
  const read = () => posterLines(top.children).map((label) => label.text);
  drawn.length = 0;
  pad.update(s, portrait, 1 / 60);
  assert.ok(read().includes('MEAT COPTER!'));
  const key = posterLines(top.children).find((c) => c.text === 'MEAT COPTER!');
  if (!key) throw new Error('Missing move name');
  assert.equal('renderPipeId' in key && key.renderPipeId, 'bitmapText');
  const readyX = key.x;
  const readyWidth = key.width;
  playButtons(s, 'S');
  assert.equal(s.meter.special?.id, 'copter');
  pad.update(s, portrait, 1 / 60);
  assert.equal(key.x, readyX);
  assert.equal(key.width, readyWidth);
  pad.update(s, portrait, 0.14);
  const middle = key.x;
  pad.update(s, portrait, 0.19);
  assert.ok(readyX < middle && middle < key.x);
  assert.ok(key.width >= readyWidth);
  s.tally.combo = 146;
  s.tally.coins = 8679;
  s.tally.score = 1542930;
  for (const layout of [portrait, short]) {
    pad.update(s, layout, 1 / 60);
    hud.update(s, layout, 0.1);
    assert.equal(key.text, 'MEAT COPTER!');
    const totals = posterLines(hud.view.children).filter(printed);
    assert.deepEqual(
      totals.map((row) => row.text),
      ['1,542,930', '146×', '8679'],
    );
    const [score, combo, coins] = totals;
    if (!score || !combo || !coins)
      throw new Error('Missing score, combo or purse');
    const board = layout.board;
    assert.ok(score.width <= board.scoreSpace + 0.01 && score.height >= 14);
    assert.ok(coins.width < board.head && coins.height >= 12);
    assert.ok(combo.getBounds().width <= board.comboSpace + 0.01);
    assert.ok(key.width < layout.pads.S.w);
  }
  assert.deepEqual(drawn, []);
});

void test('the SPECIAL key on level twenty replaces an empty starter draw and holds the laser until its last frame', async (t) => {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  await art.load(costumePath('orbital'));
  const pad = new SpecialPad(art);
  t.after(() => pad.view.destroy({ children: true }));
  const face = pad.view.children.at(-1);
  if (!face) assert.fail('Missing SPECIAL key');
  const layout = phone(390, 844, 2);
  const resume = createFury({ seed: 11 }).checkpoint;
  resume.stop = 18;
  const s = createFury({ seed: 11, resume });
  pad.update(s, layout, 0);
  const icon = face.children.find(
    (c) => 'texture' in c && c.texture === art.stunt('copter'),
  );
  if (!icon || !('texture' in icon)) assert.fail('Missing starter');
  advanceFuryStop(s);
  s.phase = 'wave';
  s.tally.hits = 20;
  marchingSheep(s, 0.8, 1);
  marchingSheep(s, 3, -1);
  pad.update(s, layout, STEP);
  assert.equal(icon.texture, art.stunt('orbital'));
  playButtons(s, 'S');
  while (s.step < SPECIAL_TICKS.orbital) playButtons(s);
  assert.equal(s.tally.drawnSpecial, 'dung');
  pad.update(s, layout, STEP);
  assert.equal(icon.texture, art.stunt('orbital'));
  playButtons(s);
  pad.update(s, layout, STEP);
  assert.equal(icon.texture, art.stunt('dung'));
});

void test('the first fatality, every POWER credit, all specials and ringside heckles use letters already on the page', (t) => {
  const { drawn, ink } = letteringCanvas(t);
  const warmed = FURY_LETTERS.chars;
  const initial = ink.bytes();
  const sign = new SafetySign();
  const markers = new Evidence();
  const key = ringLettering(40);
  t.after(() => {
    key.destroy();
    markers.view.destroy({ children: true });
    sign.view.destroy({ children: true });
  });
  drawn.length = 0;
  const layout = phone(390, 844, 2);
  sign.update(3, 0, layout);
  sign.report(1, 3.5);
  sign.update(3.5, 0, layout);
  markers.mark(40, 0);
  const count = posterLines(sign.view.children).find(printed);
  const marker = markers.view.getChildByLabel('exhibit');
  const number = posterLines(marker?.children ?? []).find(printed);
  assert.equal(count?.text, '0');
  assert.equal(number?.text, '1');
  const lines = Object.values(SPECIALS).flatMap(({ name, cry }) => [
    name + '!',
    cry,
  ]);
  for (const { name } of Object.values(FOOTWORK_BILL))
    lines.push(name.toUpperCase());
  for (let stop = 0; stop < 240; stop++) lines.push(...ringsideAt(stop));
  for (const line of lines) {
    for (const glyph of line) assert.ok(warmed?.includes(glyph), line);
    key.text = line;
    assert.ok(key.width > 0);
  }
  assert.deepEqual(drawn, []);
  assert.equal(ink.bytes(), initial);
});

void test('mashing SPECIAL moves the spring once per charge and lights up again with the twentieth fresh kick', async (t) => {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  const pad = new SpecialPad(art);
  t.after(() => {
    pad.view.destroy({ children: true });
  });
  const layout = phone(390, 844, 2);
  const top = pad.view.children.at(-1);
  if (!top) throw new Error('Missing SPECIAL key');
  const s = chargedWave();
  s.stop = 29;
  s.tally.hits = 20;
  s.mods.furyGain = 0;
  s.chart.push(marchingSheep(s, 60, -1));
  s.enemies.pop();
  marchingSheep(s, 0, 1);
  pad.update(s, layout, 0);
  playButtons(s, 'S');
  pad.update(s, layout, 1 / 60);
  const pressed = top.y;
  assert.ok(pressed > 0);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 20, uses: 1 });
  for (let i = 1; i < SPECIAL_TICKS.quake; i++) {
    if (i % 15 === 0) {
      marchingSheep(s, s.time, 1);
      marchingSheep(s, s.time, -1);
      playButtons(s, 'R', 'L', 'S');
    } else playButtons(s, 'S');
    pad.update(s, layout, STEP);
    if (i >= 16) assert.equal(top.y, 0);
  }
  assert.equal(s.tally.hits, 30);
  assert.equal(s.meter.special?.id, 'quake');
  assert.equal(
    playButtons(s, 'S').find((e) => e.type === 'special'),
    undefined,
  );
  pad.update(s, layout, STEP);
  assert.equal(top.y, 0);
  for (let i = 0; i < 5; i++) {
    for (let t = 0; t < 15; t++) playButtons(s, 'S');
    marchingSheep(s, s.time, 1);
    marchingSheep(s, s.time, -1);
    playButtons(s, 'L', 'R');
    pad.update(s, layout, STEP);
    assert.equal(top.y, 0);
  }
  assert.equal(s.tally.hits, 40);
  const launches = playButtons(s, 'S', 'S').filter(
    (e) => e.type === 'special' && e.stage === 'fire',
  );
  assert.deepEqual(launches, [{ type: 'special', id: 'dung', stage: 'fire' }]);
  pad.update(s, layout, 1 / 60);
  assert.equal(top.y, pressed);
  playButtons(s, 'S');
  pad.update(s, layout, 1 / 60);
  assert.ok(top.y > 0 && top.y < pressed);
});

void test('an orbital launch moves live whiff and bean labels clear of the button, the chicken and the pony', (t) => {
  letteringCanvas(t);
  const layer = new Litter().view;
  const popups = new Popups(layer);
  const banner = new Banner();
  t.after(() => {
    banner.view.destroy({ children: true, context: true });
    layer.destroy({ children: true });
  });
  const mini = phone(320, 568, 2);
  const s = chargedWave(0, 0);
  marchingSheep(s, 1.7, 1);
  popups.show('EMERGENCY BEANS', mini.cx, mini.ground - 200 * mini.zoom, {
    size: 26,
  });
  popups.show('WHIFF!', mini.cx + 42, mini.ground - 115 * mini.zoom);
  popups.update(0.12, mini, banner.room(s));
  playButtons(s, 'S');
  assert.equal(s.meter.special?.id, 'orbital');
  banner.show({
    title: SPECIALS.orbital.name,
    sub: SPECIALS.orbital.cry,
    move: 'special',
  });
  for (const layout of [mini, phone(568, 320, 2), phone(1024, 1366, 2)]) {
    banner.update(s, layout, 1 / 30);
    popups.update(1 / 30, layout, banner.room(s));
    const lines = posterLines(layer.children);
    assert.deepEqual(
      lines.map((word) => word.text.replaceAll('\n', ' ')),
      ['EMERGENCY BEANS', 'WHIFF!'],
    );
    const desk =
      Math.max(layout.board.bottom, layout.sky.bottom) + 122 * layout.zoom;
    for (const label of lines) {
      const bounds = label.getBounds();
      assert.ok(bounds.minY >= desk, layout.width + ' / ' + bounds.minY);
      assert.ok(bounds.maxY < layout.pads.R.y);
      assert.ok(bounds.minX >= layout.cx + layout.sky.gap - 0.01);
      assert.ok(bounds.maxX <= layout.board.right + 0.01);
    }
  }
});
