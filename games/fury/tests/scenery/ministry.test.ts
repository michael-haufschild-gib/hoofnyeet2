import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { MinistryOffice } from '../../src/view/scenery/office/ministry';

function office(t: TestContext) {
  const picture = bitmapTexture(new FakeBitmap(1536, 1024), 'court');
  const parts = bitmapTexture(new FakeBitmap(512, 360), 'equipment');
  const desk = new MinistryOffice(picture, parts);
  t.after(() => {
    desk.view.destroy({ children: true });
    picture.destroy(true);
    parts.destroy(true);
  });
  const find = (label: string, group = desk.view) => {
    const item = group.getChildByLabel(label, true);
    if (!item) throw new Error('Lost ' + label);
    return item;
  };
  return { desk, find, parts, picture };
}

function pinned(a: { x: number; y: number }, b: { x: number; y: number }) {
  assert.ok(Math.abs(a.x - b.x) < 1e-6);
  assert.ok(Math.abs(a.y - b.y) < 1e-6);
}

void test('the two receivers sit on their painted paper stacks before and after a call', (t) => {
  const { desk, find } = office(t);
  const red = find('receiver', find('red line'));
  const black = find('receiver', find('black line'));
  for (const time of [0, 5.32, 8.4]) {
    desk.frame(time, 0, 0.68, 0);
    assert.deepEqual([red.x, red.y, black.x, black.y], [1150, 657, 224, 345]);
    assert.equal(red.rotation, 0);
  }
  desk.frame(0.56, 3, 0.68, 0);
  assert.ok(red.y < 650);
  assert.ok(Math.abs(red.rotation) > 0.12);
});

void test('every coil stays attached to both ends during a mirrored crossing and a skipped frame', (t) => {
  const { desk, find } = office(t);
  desk.view.scale.set(-0.6, 0.6);
  desk.view.position.set(1192, -152);
  for (const color of ['red', 'black']) {
    const line = find(color + ' line');
    const receiver = find('receiver', line);
    const flex = line.getChildrenByLabel('coil');
    const socket = find('socket', line);
    assert.equal(flex.length, color === 'red' ? 17 : 14);
    for (const time of [
      0.25, 0.51, 1.96, 2.11, 2.84, 4.29, 4.61, 6.58, 13.41,
    ]) {
      desk.frame(time, 3, 0.68, 0);
      const point = color === 'red' ? { x: 25, y: -22 } : { x: -63, y: -28 };
      let tip = receiver.toGlobal(point);
      for (const link of flex) {
        pinned(tip, link.toGlobal({ x: 1, y: 8 }));
        tip = link.toGlobal({ x: 23, y: 8 });
      }
      pinned(tip, socket.toGlobal({ x: 13, y: 12 }));
    }
  }
});

void test('the double doors pivot on their jambs and cover the retreating chair', (t) => {
  const { desk, find } = office(t);
  const hall = find('corridor');
  const left = find('left door');
  const right = find('right door');
  const chair = find('duty judge');
  for (const time of [1.2, 4.94]) {
    desk.frame(time, 1, 0.68, 0);
    assert.ok(chair.zIndex > hall.zIndex && chair.zIndex < left.zIndex);
    pinned(left.toGlobal({ x: 0, y: 93 }), { x: 770, y: 648 });
    pinned(right.toGlobal({ x: 34, y: 93 }), { x: 838, y: 648 });
    assert.ok(left.skew.y < 0 && right.skew.y > 0);
  }
  desk.frame(2.5, 1, 0.68, 0);
  assert.ok(chair.zIndex > left.zIndex);
  assert.equal(chair.y, 654);
  desk.frame(5.3, 1, 0.68, 0);
  assert.equal(find('reception').visible, false);
});

void test('the raised hammer touches the mouthpiece at pickup and at hangup', (t) => {
  const { desk, find } = office(t);
  const gavel = find('gavel');
  const grille = desk.view.getChildrenByLabel('speaker', true)[1];
  if (!grille) throw new Error('Missing mouthpiece');
  for (const time of [2.45, 4.16]) {
    desk.frame(time, 2, 0.68, 0);
    const a = gavel.toGlobal({ x: 64, y: 26 });
    const b = grille.toGlobal({ x: 35, y: 37 });
    assert.ok(Math.abs(a.x - b.x) < 2);
    assert.ok(Math.abs(a.y - b.y) < 10);
  }
});

void test('the second honk throws the wig clear and a late frame lands it back on the clerk', (t) => {
  const { desk, find } = office(t);
  const mouth = find('jaw');
  const wig = find('wig');
  desk.frame(3.67, 0, 0.68, 0);
  assert.equal(mouth.scale.y, 1);
  desk.frame(3.97, 0, 0.68, 0);
  assert.equal(wig.y, -77);
  desk.frame(4.4, 0, 0.68, 0);
  assert.equal(wig.y, -21);
  assert.equal(mouth.scale.y, 0.28);
});

void test('the bronze seal follows the handset and folds forms above the lane even at tier three', (t) => {
  const { desk, find } = office(t);
  const seal = find('bronze');
  const slips = desk.view.getChildrenByLabel('filing', true);
  desk.frame(4.33, 3, 0.68, 0);
  assert.equal(seal.y, 488);
  desk.frame(4.58, 3, 0.68, 0);
  assert.equal(seal.y, 562);
  desk.frame(4.79, 3, 0.68, 0);
  const airborne = slips.filter((s) => s.visible && s.x > 1040);
  assert.equal(airborne.length, 1);
  assert.ok(airborne.every((s) => s.getBounds().maxY < 680));
});

void test('the Ministry waits out the painting dissolve and releases both atlas subscriptions on travel', (t) => {
  const { desk, find, picture, parts } = office(t);
  desk.frame(0.57, 0, 0.68, 0.6);
  const red = find('receiver', find('red line'));
  assert.equal(red.y, 657);
  desk.frame(3.16, 0, 0.68, 0.6);
  assert.equal(red.y, 617);
  desk.frame(2.9, 0, 0.55, 0);
  assert.equal(red.y, 657);
  assert.equal(picture.listenerCount('update'), 1);
  assert.equal(parts.listenerCount('update'), 1);
  desk.view.destroy({ children: true });
  assert.equal(picture.listenerCount('update'), 0);
  assert.equal(parts.listenerCount('update'), 0);
  assert.equal(picture.destroyed, false);
  assert.equal(parts.destroyed, false);
});
