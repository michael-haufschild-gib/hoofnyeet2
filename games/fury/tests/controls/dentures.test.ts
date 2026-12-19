import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { theatre } from '../support/theatre';
import { FuryArt } from '../../src/view/art';
import { Dentures } from '../../src/view/controls/dentures';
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
  rack.setCharge(0, -1, 172, 39, 14);
  const first = tooth(0);
  const dark = first.tint;
  rack.setCharge(1, -1, 172, 39, 14);
  rack.advance(tall, 0);
  const { L, S } = tall.pads;
  const x = S.x + rack.x + first.x;
  const y = S.y + rack.y + first.y;
  assert.ok(x > L.x && x < L.x + L.w);
  assert.ok(y > L.y && y < L.y + L.h);
  rack.advance(tall, 0.1);
  rack.setCharge(1, -1, 145, 32, 10);
  rack.advance(wide, 0.05);
  assert.ok(first.x < -20);
  rack.advance(wide, 0.11);
  assert.equal(first.x, -20);
  assert.equal(first.tint, 0xffffff);
  assert.notEqual(dark, 0xffffff);
  assert.equal(tooth(1).tint, dark);
  rack.setCharge(5, 1, 145, 32, 10);
  rack.advance(wide, 0);
  assert.ok(wide.pads.S.x + rack.x + tooth(1).x > wide.pads.R.x);
  rack.advance(wide, 0.3);
  assert.equal(tooth(1).x, -10);
  assert.equal(first.x, -20);
});

void test('the twentieth kick bares five teeth until activation and a refund restores the full rack without replaying a flight', (t) => {
  const { rack, tooth } = bank(t);
  rack.setCharge(16, 1, 145, 32, 10);
  rack.advance(wide, 0.05);
  assert.equal(tooth(3).x, 10);
  rack.setCharge(20, -1, 145, 32, 10);
  rack.advance(wide, 0.14);
  assert.equal(rack.visible, true);
  assert.ok(tooth(4).x < 20);
  rack.advance(wide, 0.2);
  for (let i = 0; i < 5; i++) {
    assert.equal(tooth(i).x, (i - 2) * 10);
    assert.equal(tooth(i).tint, 0xffffff);
  }
  rack.setCharge(20, -1, 172, 39, 14);
  assert.equal(rack.visible, true);
  assert.equal(tooth(4).x, 28);
  rack.setCharge(null, -1, 172, 39, 14);
  rack.advance(tall, 0.14);
  assert.ok(tooth(0).x < -28 && tooth(4).x > 28);
  assert.ok(tooth(2).y < 0);
  rack.advance(tall, 0.2);
  assert.equal(rack.visible, false);
  rack.setCharge(20, null, 172, 39, 14);
  rack.advance(tall, 0.14);
  assert.equal(rack.visible, true);
  assert.equal(tooth(4).x, 28);
  assert.equal(tooth(4).tint, 0xffffff);
  rack.setCharge(0, -1, 172, 39, 14);
  assert.equal(rack.visible, true);
  assert.equal(tooth(4).x, 28);
  assert.notEqual(tooth(4).tint, 0xffffff);
  rack.setCharge(20, null, 172, 39, 14);
  rack.advance(tall, 0.04);
  assert.equal(tooth(4).x, 28);
  assert.equal(tooth(4).tint, 0xffffff);
});

void test('twenty kicks fill five teeth in quarters and each unfilled part follows its own tooth in flight', async (t) => {
  const art = theatre(t, 120, 142);
  await art.prepareCommon();
  const rack = new Dentures(art);
  t.after(() => rack.destroy({ children: true }));
  const shade = rack.getChildByLabel('unfilled quarters');
  if (!shade || !('texture' in shade)) assert.fail('Missing tooth shading');
  const teeth = rack.children.filter(
    (c) => 'texture' in c && c.texture === art.common('carnage/tooth'),
  );
  assert.equal(teeth.length, 5);
  for (let value = 0; value <= 20; value++) {
    rack.setCharge(value, value % 2 === 1 ? -1 : 1, 172, 39, 14);
    for (const i of [0.1, 0.17]) {
      rack.advance(tall, i);
      const quarters = value % 4;
      assert.equal(shade.visible, quarters > 0);
      const lit = teeth.filter((tooth) => tooth.tint === 0xffffff).length;
      assert.equal(lit * 4 - (quarters ? 4 - quarters : 0), value);
      if (!shade.visible) continue;
      const tooth = teeth[Math.floor(value / 4)];
      if (!tooth) assert.fail('Missing socket');
      assert.equal(shade.tint, 0xa65bb6);
      assert.equal(shade.x, tooth.x);
      assert.equal(shade.y, tooth.y);
      assert.equal(shade.rotation, tooth.rotation);
      const offset = quarters * 30;
      assert.equal(
        shade.texture,
        art.frame('/art/carnage/tooth.webp', offset, 0, 120 - offset, 142),
      );
      const bounds = shade.getLocalBounds();
      assert.equal(bounds.x, offset - 60);
      assert.equal(bounds.y, -71);
      assert.ok(
        Math.abs(shade.width - (tooth.width * (4 - quarters)) / 4) < 0.00001,
      );
      assert.equal(shade.height, tooth.height);
    }
  }
  rack.setCharge(null, null, 172, 39, 14);
  assert.equal(shade.visible, false);
  rack.advance(tall, 0.32);
  assert.equal(rack.visible, false);
  rack.setCharge(13, null, 172, 39, 14);
  rack.advance(tall, 0);
  assert.equal(shade.x, 14);
});
