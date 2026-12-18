import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { ClockTower } from '../../src/view/scenery/tower';

function makeClock(t: TestContext) {
  const picture = bitmapTexture(new FakeBitmap(1368, 912), 'clock');
  const atlas = bitmapTexture(new FakeBitmap(512, 256), 'clockwork');
  const clock = new ClockTower(picture, atlas);
  function part(name: string) {
    const item = clock.view.getChildByLabel(name, true);
    if (!item) throw new Error('Missing ' + name);
    return item;
  }
  t.after(() => {
    clock.view.destroy({ children: true, context: true });
    picture.destroy(true);
    atlas.destroy(true);
  });
  return { clock, part, picture, atlas };
}

void test('one minute turn advances the hour hand by one twelfth and keeps every spindle still on a mirrored painting', (t) => {
  const { clock, part } = makeClock(t);
  clock.view.position.set(684, 30);
  clock.view.scale.set(-0.5, 0.5);
  const pins = [
    ['minute-shaft', 329, 367],
    ['hour-shaft', 329, 367],
    ['wheel-shaft', 566, 133],
    ['pinion-shaft', 644, 69],
    ['drive-shaft', 425, 526],
    ['pendulum', 329, 367],
  ] as const;
  for (const time of [0, 1.25, 3.5, 6, 9.1, 12]) {
    clock.frame(time, 3, 0.75, 0);
    for (const [name, x, y] of pins) {
      const pin = part(name).toGlobal({ x: 0, y: 0 });
      assert.deepEqual([pin.x, pin.y], [684 - x / 2, 30 + y / 2]);
    }
  }
  assert.equal(part('minute-shaft').rotation, 2 * Math.PI);
  assert.equal(part('hour-shaft').rotation, Math.PI / 6);
  assert.equal(part('wheel-shaft').rotation, Math.PI);
  assert.equal(part('pinion-shaft').rotation, -2 * Math.PI);
});

void test('the brass hands keep their cast shadows aligned and their sweep moving between releases', (t) => {
  const { clock, part } = makeClock(t);
  let last = 0;
  for (let tick = 1; tick <= 90; tick++) {
    clock.frame(tick / 60, tick % 4, 1, 0);
    const minute = part('minute-shaft');
    assert.ok(minute.rotation > last);
    last = minute.rotation;
    for (const key of ['hour', 'minute']) {
      const hand = part(key + '-shaft');
      const shade = part(key + 'Shade-shaft');
      assert.equal(shade.rotation, hand.rotation);
      const tip = hand.toGlobal({ x: 55, y: -42 });
      const cast = shade.toGlobal({ x: 55, y: -42 });
      assert.ok(Math.abs(cast.x - tip.x + 4) < 0.001);
      assert.ok(Math.abs(cast.y - tip.y - 5) < 0.001);
    }
  }
  assert.ok(part('pendulum').rotation < -0.4);
});

void test('both cuckoo eyes clear the eaves at twelve and stay on the steel through recoil and a dropped frame', (t) => {
  const { clock, part } = makeClock(t);
  const eyes = [part('farEye'), part('nearEye')];
  const springs = clock.view.getChildrenByLabel('steel', true);
  assert.equal(springs.length, 2);
  const shot = () => eyes.map((eye) => [eye.x, eye.y, eye.rotation]);
  clock.frame(10.39, 0, 1, 0);
  const extended = shot();
  assert.ok(part('nearEye').x > 397);
  assert.ok(part('farEye').x > 452);
  for (let tick = 0; tick <= 120; tick++) {
    clock.frame(9.8 + tick / 60, 1, 1, 0);
    for (const [index, steel] of springs.entries()) {
      const eye = eyes[index];
      if (!eye) throw new Error('Unpaired spring');
      const end = steel.toGlobal({ x: 43, y: -38 });
      assert.ok(Math.hypot(end.x - eye.x, end.y - eye.y) < 14);
    }
  }
  clock.frame(10.39, 3, 1, 0);
  assert.deepEqual(shot(), extended);
});

void test('a travelling clock stays painted through the dissolve and the lower cog stays still when it reaches the lane', (t) => {
  const { clock, part } = makeClock(t);
  clock.frame(0.45, 0, 0.7, 0.6);
  assert.equal(clock.view.alpha, 0);
  clock.frame(0.76, 2, 0.7, 0.6);
  assert.equal(clock.view.alpha, 1);
  assert.equal(part('lower-clock').visible, true);
  clock.frame(1.6, 2, 0.6, 0.6);
  assert.equal(part('lower-clock').visible, false);
  assert.equal(part('clock-face').visible, true);
});

void test('a discarded clock releases its frame rectangles while a mirrored copy keeps the shared atlas', (t) => {
  const { clock, part, picture, atlas } = makeClock(t);
  const mirror = new ClockTower(picture, atlas);
  t.after(() => mirror.view.destroy({ children: true, context: true }));
  const hub = part('hub');
  const other = mirror.view.getChildByLabel('hub', true);
  if (!other || !isTextured(hub) || !isTextured(other))
    throw new Error('Missing pivot texture');
  const owned = hub.texture;
  assert.notEqual(owned, other.texture);
  assert.equal(owned.source, other.texture.source);
  clock.view.destroy({ children: true, context: true });
  mirror.frame(5, 3, 1, 0);
  assert.deepEqual(
    [owned.destroyed, other.texture.destroyed, atlas.source.destroyed],
    [true, false, false],
  );
});

function isTextured(
  child: object,
): child is { texture: ReturnType<typeof bitmapTexture> } {
  return 'texture' in child;
}
