import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { demolitionResult } from '../../src/sim/demolition';
import { Litter } from '../../src/view/arena/litter';
import { ScrapFireworks } from '../../src/view/demolition/fireworks';
import { fitLayout } from '../../src/view/stage';
import { demolitionRing } from './ringside';

function yard(t: TestContext) {
  const effect = new ScrapFireworks();
  const { view } = effect;
  const room = new Litter().view;
  t.after(() => {
    view.destroy({ children: true, context: true });
    room.destroy();
  });
  function fit(width: number, height: number, ground: number, scale: number) {
    const layout = fitLayout({
      width,
      height,
      safe: { top: 0, left: 0, bottom: 0, right: 0 },
      dpr: 2,
    });
    room.position.set(width / 2, ground);
    room.scale.set(scale);
    return (age: number, reduced = false) =>
      effect.draw(layout, room, age, reduced, 0);
  }
  const draw = fit(390, 844, 437, 0.59);
  return { view, room, draw, fit };
}

void test('the last kick erupts at the Trabant and clears the rising engine before the wheels land', (t) => {
  const { view, room, draw } = yard(t);
  assert.equal(view.visible, false);
  draw(0);
  assert.equal(view.visible, true);
  const flame = view.getChildByLabel('detonation');
  if (!flame) assert.fail('Missing impact at the chassis');
  assert.equal(flame.getGlobalPosition().x, room.x);
  assert.equal(flame.getGlobalPosition().y, room.y - 65 * room.scale.y);
  const first = flame.getBounds().width;
  assert.ok(first > 70);
  draw(12);
  assert.ok(flame.getBounds().width > 290);
  assert.ok(flame.getBounds().maxY < room.y + 6);
  draw(39);
  assert.equal(flame.visible, false);
  const steam = view.getChildrenByLabel('fire cloud').filter((p) => p.visible);
  assert.ok(steam.length >= 6);
  const engine = room.y - 192 * room.scale.y;
  assert.ok(steam.every((p) => !p.getBounds().containsPoint(room.x, engine)));
  draw(100);
  assert.ok(steam.every((p) => !p.visible));
});

void test('the impact throws ribbons up and gravity brings them back above the pony throughout a phone turn', (t) => {
  const { view, room, draw, fit } = yard(t);
  draw(36);
  const bits = view.getChildrenByLabel('paper curl');
  assert.ok(bits.length >= 8);
  const ribbon = bits[0];
  if (!ribbon) assert.fail('No streamer');
  const early = ribbon.getGlobalPosition().y;
  draw(128);
  const high = ribbon.getGlobalPosition().y;
  assert.ok(early - high > 50);
  const frame = bits.map((p) => p.getGlobalTransform());
  draw(284);
  assert.ok(ribbon.getGlobalPosition().y > high + 10);
  const short = fit(568, 320, 230, 0.57);
  for (const tick of [100, 180, 287, 349, 419]) {
    short(tick);
    const scraps = view.children.filter((p) => p.visible && p.alpha > 0.3);
    assert.ok(scraps.length >= 10);
    for (const part of scraps) {
      const b = part.getBounds();
      assert.ok(b.maxY < room.y - 130 * room.scale.y);
      assert.ok(b.minY >= 0);
    }
  }
  fit(390, 844, 437, 0.59)(128);
  assert.deepEqual(
    bits.map((p) => p.getGlobalTransform()),
    frame,
  );
});

void test('the fanfare sends a second volley from both cannon mouths on tick 420 and leaves the prize watch clear', (t) => {
  const { view, room, fit } = yard(t);
  for (const [w, h, floor, unit] of [
    [320, 480, 274, 0.48],
    [390, 844, 437, 0.59],
    [568, 320, 230, 0.57],
    [1280, 720, 528, 1.2],
  ] as const) {
    const frame = fit(w, h, floor, unit);
    frame(419);
    const guns = view.getChildrenByLabel('confetti cannon');
    const stars = view.getChildrenByLabel('comet star');
    assert.equal(guns.length, 2);
    assert.ok(stars.length >= 12);
    assert.ok(stars.every((p) => !p.visible));
    frame(420);
    for (const gun of guns) {
      assert.ok(gun.visible && Math.abs(gun.x) > w * 0.38);
      const fired = stars.filter(
        (star) => star.visible && star.x === gun.x && star.y === gun.y,
      );
      assert.equal(fired.length, stars.length / 2);
      const origin = gun.getGlobalPosition();
      frame(426);
      assert.ok(gun.getGlobalPosition().y > origin.y);
      assert.ok(fired.every((star) => star.getGlobalPosition().y < origin.y));
      frame(420);
    }
    frame(472);
    const xs = stars.map((p) => p.x);
    assert.ok(Math.max(...xs) - Math.min(...xs) > w * 0.7);
    assert.ok(stars.every((p) => p.visible && p.alpha > 0.8));
    for (const age of [0, 8, 25, 41, 80, 101, 401, 420, 446, 481, 514, 539]) {
      frame(age);
      const span = view.getBounds();
      assert.ok(span.maxY < room.y + 14 * unit, w + ' wide at ' + age);
      assert.ok(span.minY >= 0);
    }
    assert.ok(view.children.every((p) => !p.visible || p.alpha < 0.05));
    frame(540);
    assert.equal(view.visible, false);
  }
});

void test('reduced motion freezes a victory tableau on the first frame without covering the wreck or rebuilding shapes', (t) => {
  const { draw, view, room } = yard(t);
  const art = view.children.map((p) => Reflect.get(p, 'context'));
  assert.ok(new Set(art).size <= 8);
  const print = () =>
    view.children
      .filter((p) => p.visible)
      .map((p) => [p.alpha, p.getGlobalTransform()]);
  draw(0, true);
  const still = print();
  assert.ok(still.length >= 16);
  assert.ok(view.getChildrenByLabel('comet star').some((p) => p.visible));
  assert.ok(view.getBounds().maxY < room.y - 135 * room.scale.y);
  for (const tick of [37, 101, 382, 420, 477, 539]) {
    draw(tick, true);
    assert.deepEqual(print(), still);
  }
  draw(8);
  draw(378);
  draw(456);
  assert.equal(view.children.length, art.length);
  for (const [i, p] of view.children.entries())
    assert.equal(Reflect.get(p, 'context'), art[i]);
});

void test('the real victory plate leaves both muzzles and at least half of the rising stars in view after rotation', async (t) => {
  const r = await demolitionRing(t);
  while (demolitionResult(r.round) === 'playing') r.strike();
  const layer = r.ring.view.getChildByLabel('yard fireworks');
  const sign = r.ring.view.getChildByLabel('prize plate', true);
  const watch = r.ring.view.getChildByLabel('prize watch', true);
  if (!layer || !sign || !watch) assert.fail('Missing stage result');
  let age = 0;
  for (const tick of [420, 447, 470]) {
    while (age < tick) {
      r.step();
      age++;
    }
    for (const [w, h, bottom, top, side] of [
      [320, 480, 34],
      [390, 844],
      [390, 844, 34, 47],
      [768, 1024],
      [568, 320, 21, 0, 44],
      [1280, 720],
    ] as const) {
      r.resize(w, h, bottom, top, side);
      const box = sign.getBounds();
      const volley = layer.getChildrenByLabel(
        tick === 420 ? 'confetti cannon' : 'comet star',
      );
      const outside = volley.filter((p) => {
        const at = p.getGlobalPosition();
        return p.visible && !box.containsPoint(at.x, at.y);
      });
      assert.ok(
        outside.length >= (tick === 420 ? 2 : 8),
        w + ' wide at ' + tick + ' shows ' + outside.length,
      );
      assert.ok(layer.getBounds().maxY < watch.getBounds().minY);
    }
  }
});
