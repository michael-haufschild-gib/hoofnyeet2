import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FuryArt } from '../../src/view/art';
import { Dentures } from '../../src/view/controls/dentures';
import { fitLayout } from '../../src/view/stage';

const safe = { top: 0, right: 0, bottom: 0, left: 0 };
const tall = fitLayout({ width: 320, height: 568, safe, dpr: 2 });
const wide = fitLayout({ width: 568, height: 320, safe, dpr: 2 });

function bank(t: TestContext) {
  const rack = new Dentures(new FuryArt().common('carnage/tooth'));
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
  rack.setCharge(2, 1, 145, 32, 10);
  rack.advance(wide, 0);
  assert.ok(wide.pads.S.x + rack.x + tooth(1).x > wide.pads.R.x);
  rack.advance(wide, 0.3);
  assert.equal(tooth(1).x, -10);
  assert.equal(first.x, -20);
});

void test('the fifth kick bares five teeth until activation and a refund restores the full rack without replaying a flight', (t) => {
  const { rack, tooth } = bank(t);
  rack.setCharge(4, 1, 145, 32, 10);
  rack.advance(wide, 0.05);
  assert.equal(tooth(3).x, 10);
  rack.setCharge(5, -1, 145, 32, 10);
  rack.advance(wide, 0.14);
  assert.equal(rack.visible, true);
  assert.ok(tooth(4).x < 20);
  rack.advance(wide, 0.2);
  for (let i = 0; i < 5; i++) {
    assert.equal(tooth(i).x, (i - 2) * 10);
    assert.equal(tooth(i).tint, 0xffffff);
  }
  rack.setCharge(5, -1, 172, 39, 14);
  assert.equal(rack.visible, true);
  assert.equal(tooth(4).x, 28);
  rack.setCharge(null, -1, 172, 39, 14);
  rack.advance(tall, 0.14);
  assert.ok(tooth(0).x < -28 && tooth(4).x > 28);
  assert.ok(tooth(2).y < 0);
  rack.advance(tall, 0.2);
  assert.equal(rack.visible, false);
  rack.setCharge(5, null, 172, 39, 14);
  rack.advance(tall, 0.14);
  assert.equal(rack.visible, true);
  assert.equal(tooth(4).x, 28);
  assert.equal(tooth(4).tint, 0xffffff);
  rack.setCharge(0, -1, 172, 39, 14);
  assert.equal(rack.visible, true);
  assert.equal(tooth(4).x, 28);
  assert.notEqual(tooth(4).tint, 0xffffff);
  rack.setCharge(5, null, 172, 39, 14);
  rack.advance(tall, 0.04);
  assert.equal(tooth(4).x, 28);
  assert.equal(tooth(4).tint, 0xffffff);
});
