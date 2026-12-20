import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { loadedSpecialPad } from './stand-fixture';
import { theatre } from '../support/theatre';
import { FuryArt } from '../../src/view/art';
import { Dentures } from '../../src/view/controls/dentures';
import { pauseTip } from '../../src/content/quips';
import { SpecialPad } from '../../src/view/controls/special-pad';
import { SPECIAL_STEPS, chargedWave, marchingSheep } from '../combat/entrants';
import { letteringCanvas, posterLines } from '../support/lettering';
import { fitLayout } from '../../src/view/stage';

const safe = { top: 0, right: 0, bottom: 0, left: 0 };
const tall = fitLayout({ width: 320, height: 568, safe, dpr: 2 });
const wide = fitLayout({ width: 568, height: 320, safe, dpr: 2 });

function bank(t: TestContext) {
  const rack = new Dentures(new FuryArt());
  t.after(() => rack.destroy({ children: true }));
  const tooth = (i: number) => {
    const found = rack.children.filter((c) => 'anchor' in c)[i];
    if (!found) throw new Error('Missing tooth ' + i);
    return found;
  };
  return { rack, tooth };
}

void test('a landed kick brings a tooth from the pressed hoof to its own socket even while turning the phone', (t) => {
  const { rack, tooth } = bank(t);
  rack.setCharge(0, -1, 172, 39, 14, 20);
  const first = tooth(0);
  const dark = first.tint;
  rack.setCharge(1, -1, 172, 39, 14, 20);
  rack.advance(tall, 0);
  const { L, S } = tall.pads;
  const x = S.x + rack.x + first.x;
  const y = S.y + rack.y + first.y;
  assert.ok(x > L.x && x < L.x + L.w);
  assert.ok(y > L.y && y < L.y + L.h);
  rack.advance(tall, 0.1);
  rack.setCharge(1, -1, 145, 32, 10, 20);
  rack.advance(wide, 0.05);
  assert.ok(first.x < -20);
  rack.advance(wide, 0.11);
  assert.equal(first.x, -20);
  assert.equal(first.tint, 0xffffff);
  assert.notEqual(dark, 0xffffff);
  assert.equal(tooth(1).tint, dark);
  rack.setCharge(5, 1, 145, 32, 10, 20);
  rack.advance(wide, 0);
  assert.ok(wide.pads.S.x + rack.x + tooth(1).x > wide.pads.R.x);
  rack.advance(wide, 0.3);
  assert.equal(tooth(1).x, -10);
  assert.equal(first.x, -20);
});

void test('the twentieth kick bares five teeth until activation and a refund restores the full rack without replaying a flight', (t) => {
  const { rack, tooth } = bank(t);
  rack.setCharge(16, 1, 145, 32, 10, 20);
  rack.advance(wide, 0.05);
  assert.equal(tooth(3).x, 10);
  rack.setCharge(20, -1, 145, 32, 10, 20);
  rack.advance(wide, 0.14);
  assert.equal(rack.visible, true);
  assert.ok(tooth(4).x < 20);
  rack.advance(wide, 0.2);
  for (let i = 0; i < 5; i++) {
    assert.equal(tooth(i).x, (i - 2) * 10);
    assert.equal(tooth(i).tint, 0xffffff);
  }
  rack.setCharge(20, -1, 172, 39, 14, 20);
  assert.equal(rack.visible, true);
  assert.equal(tooth(4).x, 28);
  rack.setCharge(null, -1, 172, 39, 14, 20);
  rack.advance(tall, 0.14);
  assert.ok(tooth(0).x < -28 && tooth(4).x > 28);
  assert.ok(tooth(2).y < 0);
  rack.advance(tall, 0.2);
  assert.equal(rack.visible, false);
  rack.setCharge(20, null, 172, 39, 14, 20);
  rack.advance(tall, 0.14);
  assert.equal(rack.visible, true);
  assert.equal(tooth(4).x, 28);
  assert.equal(tooth(4).tint, 0xffffff);
  rack.setCharge(0, -1, 172, 39, 14, 20);
  assert.equal(rack.visible, true);
  assert.equal(tooth(4).x, 28);
  assert.notEqual(tooth(4).tint, 0xffffff);
  rack.setCharge(20, null, 172, 39, 14, 20);
  rack.advance(tall, 0.04);
  assert.equal(tooth(4).x, 28);
  assert.equal(tooth(4).tint, 0xffffff);
});

async function texturedRack(t: TestContext) {
  const art = theatre(t, 120, 142);
  await art.prepareCommon();
  const rack = new Dentures(art);
  t.after(() => rack.destroy({ children: true }));
  const shade = rack.getChildByLabel('unfilled teeth');
  if (!shade || !('texture' in shade)) assert.fail('Missing tooth shading');
  return { rack, shade, art };
}

void test('one through ten kicks per tooth leave an exact unfilled slice attached through flight and rest', async (t) => {
  const { rack, shade, art } = await texturedRack(t);
  const teeth = rack.children.filter(
    (c) => 'texture' in c && c.texture === art.common('carnage/tooth'),
  );
  assert.equal(teeth.length, 5);
  for (const [, cost] of SPECIAL_STEPS) {
    const parts = cost / 5;
    for (let value = 0; value <= cost; value++) {
      rack.setCharge(value, value % 2 === 1 ? -1 : 1, 172, 39, 14, cost);
      for (const i of [0.1, 0.17]) {
        rack.advance(tall, i);
        const part = value % parts;
        assert.equal(shade.visible, part > 0);
        const lit = teeth.filter((tooth) => tooth.tint === 0xffffff).length;
        assert.equal(lit * parts - (part ? parts - part : 0), value);
        assert.equal(rack.children.at(-1)?.visible, value === cost);
        if (!shade.visible) continue;
        const tooth = teeth[Math.floor(value / parts)];
        if (!tooth) assert.fail('Missing socket');
        assert.equal(shade.tint, 0xa65bb6);
        assert.equal(shade.x, tooth.x);
        assert.equal(shade.y, tooth.y);
        assert.equal(shade.rotation, tooth.rotation);
        const offset = (part * 120) / parts;
        assert.equal(
          shade.texture,
          art.frame('/art/carnage/tooth.webp', offset, 0, 120 - offset, 142),
        );
        const bounds = shade.getLocalBounds();
        assert.ok(Math.abs(bounds.x - (offset - 60)) < 0.00001);
        assert.equal(bounds.y, -71);
        assert.ok(
          Math.abs(shade.width - (tooth.width * (parts - part)) / parts) <
            0.00001,
        );
        assert.equal(shade.height, tooth.height);
      }
    }
    rack.setCharge(null, null, 172, 39, 14, cost);
    assert.equal(shade.visible, false);
    rack.advance(tall, 0.32);
    assert.equal(rack.visible, false);
  }
  rack.setCharge(13, null, 172, 39, 14, 20);
  rack.advance(tall, 0);
  assert.equal(shade.x, 14);
});

void test('an unchanged kick count reprices the current socket without flying from an unpressed hoof', async (t) => {
  const { rack, shade } = await texturedRack(t);
  rack.setCharge(5, null, 172, 39, 14, 5);
  assert.equal(shade.visible, false);
  rack.setCharge(5, null, 172, 39, 14, 10);
  rack.advance(tall, 0);
  assert.equal(shade.visible, true);
  assert.equal(shade.x, 0);
  assert.equal(shade.width, 14 * 0.44);
  rack.setCharge(5, null, 172, 39, 14, 50);
  rack.advance(tall, 0);
  assert.equal(shade.x, -28);
  assert.equal(shade.width, 14 * 0.44);
});

void test('the last kick alone turns SPECIAL gold at each price and the same count updates on crossing', (t) => {
  letteringCanvas(t);
  const pad = new SpecialPad(new FuryArt());
  t.after(() => pad.view.destroy({ children: true }));
  const top = pad.view.children.at(-1);
  if (!top) throw new Error('Missing SPECIAL key');
  const s = chargedWave();
  marchingSheep(s, 8, -1);
  function check(hits: number, cost: number) {
    s.tally.hits = hits;
    pad.update(s, tall, 0.3);
    const [title, count] = posterLines(top?.children ?? []);
    assert.equal(title?.text, 'SPECIAL');
    assert.equal(title?.tint, hits === cost ? 0xfff5cb : 0xffffff);
    assert.equal(
      count?.text,
      hits === cost ? 'ASSQUAKE!' : hits + '/' + cost + ' KICKS',
    );
  }
  for (const [level, cost] of SPECIAL_STEPS) {
    s.stop = level - 1;
    for (let hits = 0; hits <= cost; hits++) check(hits, cost);
    s.stop++;
    check(1, cost);
  }
  s.stop = 999;
  check(49, 50);
  check(50, 50);
});

void test('pause advice uses the current stop even when the same punchline returns', () => {
  for (const [level, cost] of SPECIAL_STEPS) {
    assert.equal(
      pauseTip(7, level - 1),
      'Land ' +
        cost +
        ' kicks to charge SPECIAL. Miss the whole herd? Keep the charge.',
    );
  }
});

void test('the fiftieth kick stays readable on a narrow SPECIAL key before it turns gold', async (t) => {
  letteringCanvas(t);
  const { pad, top } = await loadedSpecialPad(t, 103, 128);
  const grin = top.getChildByLabel('unfilled teeth', true)?.parent;
  if (!grin) assert.fail('Missing SPECIAL key');
  const state = chargedWave();
  state.stop = 199;
  state.tally.hits = 49;
  const narrow = fitLayout({ width: 480, height: 276, safe, dpr: 2 });
  const tilted = fitLayout({
    width: 568,
    height: 320,
    safe: { ...safe, left: 44, right: 44, bottom: 21 },
    dpr: 2,
  });
  for (const layout of [narrow, tilted, wide, tall]) {
    pad.update(state, layout, 0.3);
    const count = posterLines(top.children)[1];
    if (!count) assert.fail('Missing charge');
    assert.match(count.text, /^49\/50( KICKS)?$/);
    const text = count.getBounds();
    const teeth = grin.getBounds();
    assert.ok(text.height >= 13);
    assert.ok(text.minX > teeth.maxX || text.maxX < teeth.minX);
    assert.ok(text.maxX < layout.pads.S.x + layout.pads.S.w);
  }
});
