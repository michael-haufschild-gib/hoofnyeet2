import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { isPaintedSprite } from '../support/theatre';
import type { pictureOf } from '../../src/view/gear/acts';
import sharp from 'sharp';
import { CAROUSEL_PARTS } from '../../src/view/players/program';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { CarnivalRide } from '../../src/view/scenery/carousel';

function midway(t: TestContext) {
  const plate = bitmapTexture(new FakeBitmap(1536, 1024), 'midnight');
  const paint = bitmapTexture(new FakeBitmap(768, 384), 'organ');
  const ride = new CarnivalRide(plate, paint);
  t.after(() => {
    ride.view.destroy({ children: true });
    plate.destroy(true);
    paint.destroy(true);
  });
  const actor = (name: string) => {
    const found = ride.view.getChildByLabel(name, true);
    if (!found) throw new Error('No ' + name + ' at the carnival');
    return found;
  };
  return { ride, actor, plate, paint };
}

void test('carriages pass behind the organ on the far half of each revolution and return to the original rod', (t) => {
  const { ride, actor } = midway(t);
  const seats = ride.view.getChildrenByLabel('carriage', true);
  assert.equal(seats.length, 8);
  const mare = actor('carriage');
  const axle = actor('pipe organ');
  const rod = actor('brass rod');
  const forward = actor('fore');
  const crank = actor('hind');
  ride.frame(0, 0, 0.67, 0);
  assert.equal(mare.x, 944);
  assert.equal(mare.zIndex, 7.5);
  assert.equal(axle.zIndex, 4);
  const extension = rod.scale.y;
  assert.equal(forward.rotation, 0.25);
  assert.equal(crank.rotation, -0.27);
  ride.frame(0.75, 2, 0.67, 0);
  assert.ok(rod.scale.y < extension);
  assert.ok(forward.rotation < 0 && crank.rotation < 0);
  ride.frame(3, 1, 0.67, 0);
  assert.equal(Math.round(mare.x), 707);
  ride.frame(6, 3, 0.67, 0);
  assert.equal(mare.zIndex, 0.5);
  assert.equal(seats.filter((s) => s.zIndex < axle.zIndex).length, 4);
  ride.frame(9, 2, 0.67, 0);
  assert.equal(Math.round(mare.x), 1181);
  ride.frame(12, 0, 0.67, 0);
  assert.ok(Math.abs(rod.scale.y - extension) < 1e-12);
  assert.equal(mare.zIndex, 7.5);
});

void test('each turn keeps one carving opaque all the way from the mane to the tail', (t) => {
  const { ride, actor } = midway(t);
  const mare = actor('carriage');
  const end = actor('end view');
  const profile = actor('profile');
  const finish = mare.tint;
  for (let i = 0; i < 720; i++) {
    ride.frame(i / 60, 2, 0.6, 0);
    assert.equal(mare.tint, finish);
    assert.equal(Math.max(profile.alpha, end.alpha), 1);
    if (i === 160 || i === 560) {
      assert.equal(profile.alpha, 0);
      assert.equal(end.alpha, 1);
      assert.ok(end.scale.x > 0.88);
    }
  }
});

void test('the near edge of a turning piano keeps its keyboard on the same side while crossing the tangent', (t) => {
  const { ride, actor } = midway(t);
  const side = actor('side panel');
  const root = actor('player piano');
  const tangent = 9 + (Math.acos(0.17) * 6) / Math.PI;
  ride.frame(tangent - 0.001, 0, 0.6, 0);
  const before = side.scale.x;
  assert.ok(before > 0.91);
  ride.frame(tangent + 0.001, 3, 0.6, 0);
  assert.ok(Math.abs(side.scale.x - before) < 0.001);
  assert.ok(Math.abs(side.x) < 0.1);
  assert.ok(root.rotation < 0.03);
});

async function shoulder(panel: ReturnType<typeof pictureOf>) {
  const { x, y, width } = panel.texture.frame;
  const row = Math.round(panel.anchor.y * panel.texture.height - 89);
  const alpha = await sharp('public' + CAROUSEL_PARTS)
    .extract({ left: x, top: y + row, width, height: 1 })
    .extractChannel(3)
    .raw()
    .toBuffer();
  const left = alpha.findIndex((a) => a > 127);
  const right = alpha.length - alpha.reverse().findIndex((a) => a > 127);
  assert.ok(left >= 0 && right > left);
  const project = (u: number) =>
    panel.x + (u - width * panel.anchor.x) * panel.scale.x;
  return () => {
    const a = project(left);
    const b = project(right);
    return { start: Math.min(a, b), end: Math.max(a, b) };
  };
}

void test('both turning pianos join their painted shoulders around the brass rod without swallowing the keyboard', async (t) => {
  const { ride } = midway(t);
  const pianos = ride.view.getChildrenByLabel('player piano', true);
  assert.equal(pianos.length, 2);
  for (const piano of pianos) {
    const [front, side] = piano.children;
    assert.ok(isPaintedSprite(front) && isPaintedSprite(side));
    const keys = await shoulder(front);
    const casework = await shoulder(side);
    for (let tick = 0; tick < 720; tick++) {
      ride.frame(tick / 60, 3, 0.61, 0);
      const a = keys();
      const b = casework();
      const lap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
      assert.ok(lap >= 0 && lap < 4, `tick ${tick}, overlap ${lap}`);
      assert.ok(Math.min(a.start, b.start) <= 0 && Math.max(a.end, b.end) >= 0);
    }
  }
});

void test('a quarter turn of the distant wheel carries each level gondola to its next projected pin', (t) => {
  const { ride, actor } = midway(t);
  const bucket = actor('bucket');
  ride.frame(0, 3, 0.6, 0);
  assert.equal(ride.view.getChildrenByLabel('bucket', true).length, 14);
  assert.deepEqual([bucket.x, bucket.y], [0, -96]);
  ride.frame(Math.PI / (2 * 0.246), 3, 0.6, 0);
  assert.ok(Math.abs(bucket.x - 84.48) < 0.001);
  assert.ok(Math.abs(bucket.y) < 0.001);
  assert.ok(Math.abs(bucket.rotation) < 0.1);
  assert.equal(actor('rim').rotation, Math.PI / 2);
});

void test('dissolving into the fairground clears the drum before the rear seats and keeps key movement out of the lane', (t) => {
  const { ride, actor } = midway(t);
  const axle = actor('pipe organ');
  const keys = actor('keyboard');
  ride.frame(0.42, 0, 0.67, 0.6);
  assert.equal(axle.visible, false);
  assert.equal(keys.visible, false);
  ride.frame(0.6, 0, 0.67, 0.6);
  assert.equal(axle.visible, true);
  ride.frame(1.4, 0, 0.67, 0.6);
  assert.equal(keys.visible, true);
  assert.ok(keys.children.some((k) => k.scale.y > 1.08));
  ride.frame(2.3, 0, 0.6, 0.6);
  assert.equal(keys.visible, false);
  assert.equal(ride.view.visible, true);
  ride.frame(1.4, 3, 0.67, 0.6);
  assert.equal(keys.visible, false);
});

void test('the last painting releases its atlas listeners without closing the shared pictures', (t) => {
  const { ride, plate, paint } = midway(t);
  assert.equal(paint.listenerCount('update'), 1);
  assert.equal(plate.listenerCount('update'), 2);
  ride.view.destroy({ children: true });
  assert.equal(paint.listenerCount('update'), 0);
  assert.equal(plate.listenerCount('update'), 0);
  assert.equal(paint.destroyed, false);
  assert.equal(plate.destroyed, false);
});

void test('a mirrored ride keeps each mount pinned to its rod and above the fighting lane through a skipped frame', (t) => {
  const { ride } = midway(t);
  ride.view.position.set(1014, -86);
  ride.view.scale.set(-0.6, 0.6);
  const seats = ride.view.getChildrenByLabel('carriage', true);
  const pins = seats.map((seat) => {
    const pole = seat.getChildByLabel('brass rod');
    const body = seat.getChildByLabel(/^(carving|player piano)$/);
    if (!pole || !body) throw new Error('Lost a mount');
    return { pole, body };
  });
  for (const time of [0, 0.5, 0.73, 1.8, 2.32, 4.1, 8.85, 11.88]) {
    ride.frame(time, 3, 0.6, 0);
    for (const { pole, body } of pins) {
      const joint = pole.toGlobal({ x: 0, y: 75 });
      const stud = body.toGlobal({ x: 0, y: 0 });
      assert.ok(Math.abs(joint.x - stud.x) < 0.001);
      assert.ok(Math.abs(joint.y - stud.y - 2.4) < 0.001);
      assert.ok(body.getBounds().maxY < 0.6 * 1024 * 0.6 - 86);
    }
  }
});
