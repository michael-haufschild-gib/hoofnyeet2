import assert from 'node:assert/strict';
import test from 'node:test';
import { midwayScene } from './workshop';
import {
  isMidwayLevel,
  midwayPage,
  MIDWAY_FIT,
} from '../../src/view/scenery/midway/pages';

const STOPS = [
  17, 18, 19, 20, 21, 22, 23, 24, 29, 30, 31, 32, 33, 34, 35, 36,
] as const;

function registered(
  actual: { x: number; y: number },
  expected: { x: number; y: number },
) {
  assert.ok(Math.abs(actual.x - expected.x) < 1e-5);
  assert.ok(Math.abs(actual.y - expected.y) < 1e-5);
}

void test('the two later tours dispatch only their sixteen resolved lunar through clock venues', () => {
  const levels = Array.from({ length: 36 }, (_, n) => n + 1);
  assert.deepEqual(levels.filter(isMidwayLevel), STOPS);
  for (const level of STOPS) {
    const { width, height, frames } = midwayPage(level);
    assert.ok(width * height * 4 < 1024 * 1024);
    const tiles = [...frames.values()];
    for (const [i, a] of tiles.entries()) {
      assert.ok(
        a.x >= 2 && a.y >= 2 && a.x + a.w < width - 1 && a.y + a.h < height - 1,
      );
      for (const b of tiles.slice(i + 1)) {
        assert.ok(
          a.x + a.w + 3 <= b.x ||
            b.x + b.w + 3 <= a.x ||
            a.y + a.h + 3 <= b.y ||
            b.y + b.h + 3 <= a.y,
        );
      }
    }
  }
});

void test('a mirrored assembly stays registered at the original picture size and releases its own page on travel', (t) => {
  for (const level of STOPS) {
    const { rig, plate, sheet, frame } = midwayScene(t, level);
    frame(3.27);
    assert.equal(sheet.listenerCount('update'), 1);
    assert.deepEqual(
      [rig.view.scale.x, rig.view.scale.y],
      [1368 / 1536, 912 / 1024],
    );
    rig.view.scale.x *= -1;
    rig.view.x = 1368;
    frame(32.091);
    registered(rig.view.toGlobal({ x: 1536, y: 1024 }), { x: 0, y: 912 });
    rig.view.destroy({ children: true });
    assert.equal(sheet.listenerCount('update'), 0);
    assert.equal(sheet.destroyed, false);
    assert.equal(plate.destroyed, false);
  }
});

void test('the nebula holds through the fade and reels the toast line back before the flag surfaces', (t) => {
  const { rig, frame, find } = midwayScene(t, 17);
  const toast = find('toast soldier');
  const cloth = find('flagstaff');
  rig.frame(0.44, 0, 0.511, 0.6);
  assert.equal(toast.y, 402);
  rig.frame(1.28, 0, 0.511, 0.6);
  assert.ok(toast.y < 264);
  frame(4.14);
  assert.equal(find('line').scale.x, 0);
  frame(5.96);
  assert.equal(toast.visible, false);
  assert.ok(cloth.visible && cloth.y < 450);
  rig.frame(5.96, 0, 0.49, 0);
  assert.equal(toast.y, 402);
});

void test('the lifeguard turns behind the canopy and leaves the skull in the socket when the empty duck shoots out', (t) => {
  const { rig, find, frame } = midwayScene(t, 18);
  const rider = find('lifeguard');
  const ring = find('abandoned tube');
  frame(1.34);
  assert.ok(rider.zIndex < find('ribs').zIndex);
  assert.ok(rider.scale.x > 0);
  frame(3.25);
  assert.ok(rider.zIndex > find('ribs').zIndex);
  assert.ok(rider.scale.x < 0);
  frame(4.7);
  assert.equal(rider.visible, false);
  assert.equal(ring.visible, true);
  assert.ok(Math.abs(ring.x - 1093) < 1e-6);
  assert.equal(rig.view.getChildByLabel('skull')?.visible, true);
});

void test('the rolling cistern keeps its lid bolted and launches three plungers in order after the flush', (t) => {
  const { rig, find, frame } = midwayScene(t, 19);
  const ship = find('galleon');
  const lid = find('lid');
  const shots = rig.view.getChildrenByLabel('plunger', true);
  assert.equal(shots.length, 3);
  for (const time of [0, 1.94, 2.95, 3.31, 4.36, 6.88, 17.26]) {
    frame(time);
    registered(
      lid.toGlobal({ x: 83, y: 224 }),
      ship.toGlobal({ x: 985, y: 471 }),
    );
  }
  frame(2.95);
  assert.ok(lid.rotation < -1.52 && lid.scale.x < 0.25);
  assert.equal(shots.filter((s) => s.visible).length, 0);
  frame(3.46);
  assert.deepEqual(
    shots.map((s) => s.visible),
    [true, true, false],
  );
  frame(3.84);
  assert.equal(shots.filter((s) => s.visible).length, 3);
});

void test('the cloche closes on four condiment booths and releases a single pickle from under its rim', (t) => {
  const { rig, find, frame } = midwayScene(t, 20);
  const hinge = find('cloche hinge');
  const pickle = find('pickle');
  const bottles = rig.view.getChildrenByLabel('pallbearer', true);
  frame(1.85);
  assert.equal(bottles.filter((b) => b.visible).length, 4);
  frame(3.3);
  assert.equal(hinge.rotation, -0.198);
  assert.ok(pickle.scale.y < 0.2);
  assert.equal(bottles.filter((b) => b.visible).length, 0);
  assert.equal(
    rig.view.getChildrenByLabel('gold', true).filter((s) => s.visible).length,
    2,
  );
  frame(4.95);
  assert.ok(pickle.y < -90);
  registered(
    hinge.toGlobal({ x: 1411, y: 420 }),
    rig.view.toGlobal({ x: 1411, y: 420 }),
  );
});

void test('the Yolk Belt indexes each shell onto the next station without sliding during the dwell', (t) => {
  const { rig, frame, find } = midwayScene(t, 29);
  const shells = rig.view.getChildrenByLabel('queue', true);
  assert.equal(shells.length, 20);
  const near = shells[16];
  if (!near) throw new Error('missing target shell');
  frame(0);
  const x = near.x;
  const k = near.scale.x;
  frame(1.39);
  assert.ok(Math.abs((near.x - 267) / (x - 267) - 1.106) < 1e-5);
  assert.ok(Math.abs(near.scale.x / k - 1.106) < 1e-5);
  const atRest = near.x;
  frame(1.53);
  assert.equal(near.x, atRest);
  frame(1.54);
  assert.ok(Math.abs(near.x - atRest) < 1e-5);
  frame(3.34);
  assert.equal(find('burst').visible, true);
});

void test('the soul wheel holds at the jam, backs up to free the halo and catches up without shifting its axle', (t) => {
  const { rig, frame, find } = midwayScene(t, 30);
  const gear = find('axle');
  frame(2.61);
  const rest = gear.rotation;
  frame(2.64);
  assert.equal(gear.rotation, rest);
  frame(3.1);
  assert.ok(gear.rotation > rest + 0.25);
  frame(4.31);
  assert.ok(gear.rotation < rest);
  frame(5.07);
  assert.equal(find('halo').visible, false);
  rig.wreck(5.07);
  frame(5.07);
  assert.ok(find('halo').scale.x < 0.01);
  frame(5.72);
  assert.equal(find('halo').scale.x, 0.81);
  registered(
    gear.toGlobal({ x: 0, y: 0 }),
    rig.view.toGlobal({ x: 1003.5, y: 535.5 }),
  );
});

void test('the washer runs both paddle rims in reverse while the glove sticks, then drains it on the slow tier', (t) => {
  const { rig, frame, find } = midwayScene(t, 31);
  const paddles = rig.view.getChildrenByLabel('paddle', true);
  const front = paddles[1];
  const rear = paddles[0];
  if (!front?.parent || !rear?.parent) throw new Error('missing paddle wheel');
  frame(2.27);
  const angle = front.parent.rotation;
  frame(3.19);
  assert.ok(front.parent.rotation < angle);
  assert.equal(rear.parent.rotation, front.parent.rotation);
  assert.equal(find('hand').visible, true);
  registered(
    front.toGlobal({ x: 89, y: 89 }),
    rig.view.toGlobal({ x: 1066, y: 502 }),
  );
  frame(4.85);
  assert.equal(find('hand').visible, false);
  assert.equal(
    rig.view.getChildrenByLabel('stream', true).filter((w) => w.visible).length,
    3,
  );
});

void test('the telescope racks out before the shutters close and the sneeze launches the crown off its stem', (t) => {
  const { rig, frame, find } = midwayScene(t, 32);
  const pivot = find('pepper telescope');
  const cap = find('finial');
  frame(1.7);
  assert.equal(find('tube').x, 1218);
  registered(
    pivot.toGlobal({ x: 1157, y: 439 }),
    rig.view.toGlobal({ x: 1157, y: 439 }),
  );
  frame(3.52);
  assert.ok(find('shutter').scale.x > 2.6);
  frame(4.68);
  assert.equal(find('shutter').scale.x, 1);
  assert.equal(cap.y, 80);
  frame(6.28);
  assert.equal(cap.y, 161);
});

void test('three fast right kicks carry all three unfinished teeth forward and a later blow cannot restart the jam', (t) => {
  const { frame, rig, find } = midwayScene(t, 30);
  const wheel = find('axle');
  rig.kick(0.73, -1);
  frame(1.5);
  const at = wheel.rotation;
  rig.wreck(1.5);
  frame(2.18);
  assert.ok(Math.abs(wheel.rotation - at) < 1e-8);
  rig.kick(2.21, 1);
  rig.kick(2.26, 1);
  rig.kick(2.31, 1);
  rig.wreck(2.35);
  frame(2.8);
  assert.ok(Math.abs(wheel.rotation - at - Math.PI / 3) < 1e-8);
  rig.kick(2.87, -1);
  frame(5.3);
  assert.ok(Math.abs(wheel.rotation - at - (2 * Math.PI) / 9) < 1e-8);
});

void test('both cistern handles plunge on the same frame and a later left hit leaves the right pump up', (t) => {
  const { frame, rig, find } = midwayScene(t, 19);
  const left = find('port pump'),
    right = find('starboard pump');
  frame(1.41);
  assert.equal(left.visible, false);
  rig.wreck(1.61);
  frame(2.41);
  assert.equal(left.scale.x, 1.68);
  rig.kick(2.53, -1);
  rig.kick(2.53, 1);
  frame(2.7);
  assert.ok(left.scale.x < 1.1 && right.scale.x < 1.1);
  rig.kick(3.02, -1);
  frame(3.18);
  assert.ok(left.scale.x < 1.12 && right.scale.x > 1.68);
});

void test('the third connected swing frees the second rubber glove and both palms stay pressed through the next wash', (t) => {
  const { frame, rig, find } = midwayScene(t, 31);
  rig.wreck(0.89);
  rig.kick(1.05, -1);
  rig.kick(1.05, 1);
  frame(2);
  assert.equal(find('second glove').visible, false);
  rig.kick(2.13, 1);
  frame(2.43);
  assert.equal(find('second glove').visible, true);
  frame(14.93);
  assert.equal(find('hand').visible, true);
  assert.equal(find('second glove').visible, true);
});

void test('a right kick sends the sneeze from the egg to the scope and it never flies back', (t) => {
  const { frame, rig, find } = midwayScene(t, 32);
  rig.wreck(0.61);
  rig.kick(1.6, 1);
  const reply = find('sneeze');
  frame(1.71);
  assert.ok(reply.x > 1030 && reply.x < 1046);
  frame(1.94);
  assert.ok(reply.x > 1121 && reply.x < 1139);
  frame(2.09);
  assert.equal(reply.visible, false);
});

void test('an unseen mirror catches the first wreck and both kicks at the same pose as the visible copy', (t) => {
  const targets = {
    17: 'toast soldier',
    18: 'abandoned tube',
    19: 'starboard pump',
    20: 'runaway skate',
    21: 'kettle lid',
    22: 'soprano',
    23: 'wig',
    24: 'marshal',
    29: 'helmet',
    30: 'halo',
    31: 'second glove',
    32: 'finial',
    33: 'saurian',
    34: 'mic',
    35: 'deliverer',
    36: 'west hatch',
  };
  for (const level of STOPS) {
    const main = midwayScene(t, level);
    const skipped = midwayScene(t, level);
    const visible = (seconds: number) =>
      main.rig.frame(seconds, 0, MIDWAY_FIT[level].ridge, 0.6);
    visible(8.8);
    for (const r of [main.rig, skipped.rig]) r.wreck(9.11);
    visible(9.54);
    for (let i = 0; i < 8; i++) {
      const at = 10.17 + i * 0.09;
      const side = i % 2 === 0 ? -1 : 1;
      main.rig.kick(at, side);
      skipped.rig.kick(at, side);
      visible(at + 0.024);
    }
    visible(10.91);
    skipped.rig.frame(10.91, 3, MIDWAY_FIT[level].ridge, 0.6);
    const first = main.find(targets[level]);
    const last = skipped.find(targets[level]);
    assert.equal(first.visible, true, targets[level]);
    assert.equal(last.visible, true, targets[level]);
    registered(first.toGlobal({ x: 0, y: 0 }), last.toGlobal({ x: 0, y: 0 }));
    registered(
      first.toGlobal({ x: 30, y: 25 }),
      last.toGlobal({ x: 30, y: 25 }),
    );
  }
});
