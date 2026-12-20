import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { midwayScene } from './workshop';
import {
  FINALE_FIT,
  type FinaleLevel,
} from '../../src/view/scenery/finale/pages';

function visit(t: TestContext, level: FinaleLevel) {
  const { rig: motion, frame: pose, find: part } = midwayScene(t, level, 1536);
  pose(0);
  return { motion, stage: motion.view, pose, part };
}
function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

void test('the grill stays on its hinge through the fade, then flips a sausage and uncovers a skeleton', (t) => {
  const { motion, pose, part } = visit(t, 21);
  const lid = part('kettle lid');
  motion.frame(0.62, 0, 0.54, 0.71);
  assert.equal(Math.abs(lid.rotation), 0);
  motion.frame(1.26, 0, FINALE_FIT[21].ridge - 0.01, 0.71);
  assert.equal(Math.abs(lid.rotation), 0);
  pose(1.43);
  assert.ok(lid.rotation < -0.71);
  assert.ok(part('rare').rotation > 2.5);
  motion.wreck(1.47);
  pose(1.81);
  assert.equal(part('well done').visible, true);
  assert.equal(part('rare').visible, false);
  assert.ok(
    distance(lid.toGlobal({ x: 18, y: 172 }), { x: 824, y: 380 }) < 0.0001,
  );
});

void test('the throne chain meets the ankle across the escape, both kicks and a hidden return', (t) => {
  const { motion, pose, stage, part } = visit(t, 22);
  const links = stage.getChildrenByLabel('link');
  assert.equal(links.length, 9);
  motion.wreck(3);
  motion.kick(3.62, -1);
  motion.kick(3.62, 1);
  for (const time of [0, 1.34, 3.77, 9.83]) {
    pose(time);
    let end: { x: number; y: number } = { x: 833, y: 552 };
    for (const link of links) {
      assert.ok(distance(link.toGlobal({ x: 3.5, y: 12 }), end) < 0.0001);
      end = link.toGlobal({ x: 20.5, y: 12 });
    }
    assert.ok(distance(part('cuff').toGlobal({ x: 14, y: 14 }), end) < 0.0001);
  }
});

void test('the first objection in the crypt raises both lawyers and the next left kick raises only its own', (t) => {
  const { motion, pose, part } = visit(t, 23);
  assert.equal(part('plaintiff').visible, false);
  motion.wreck(1.1);
  pose(1.98);
  const h = part('plaintiff').y;
  const right = part('defendant').y;
  assert.equal(part('plaintiff').visible, true);
  motion.kick(1.98, -1);
  pose(1.98);
  assert.ok(part('plaintiff').y < h - 14);
  assert.equal(part('defendant').y, right);
  assert.ok(
    distance(part('vault').toGlobal({ x: 241, y: 149 }), { x: 1116, y: 493 }) <
      0.0001,
  );
});

void test('the red glove reaches the opposing skull at the bell, then retracts before the second punch', (t) => {
  const { pose, part } = visit(t, 24);
  const hand = part('fist');
  const target = part('brawler');
  const gap = () =>
    distance(
      hand.toGlobal({ x: 19, y: 41 }),
      target.toGlobal({ x: 40, y: 40 }),
    );
  const before = gap();
  pose(1.37);
  assert.ok(gap() < 36);
  pose(2.13);
  assert.ok(gap() > before - 8);
});

void test('a wreck without a kick rings the noon bell without denting it or throwing a punch', (t) => {
  const { motion, pose, part } = visit(t, 24);
  const bell = part('bell');
  motion.wreck(0.8);
  pose(1.08);
  assert.ok(bell.rotation > 0.6, 'swing ' + bell.rotation);
  assert.equal(bell.scale.y, 1);
  assert.equal(part('marshal').toGlobal({ x: 39, y: 39 }).x, 871);
  assert.equal(part('brawler').toGlobal({ x: 40, y: 40 }).x, 984);
  pose(1.5);
  assert.ok(bell.rotation < 0.44);
});

function noonBout(t: TestContext) {
  const { motion, pose, part, stage } = visit(t, 24);
  const [left, right] = stage.getChildrenByLabel('fist');
  if (!left || !right) throw new Error('Missing gloves');
  const marshal = part('marshal');
  const brawler = part('brawler');
  return {
    motion,
    pose,
    red: () => marshal.toGlobal(marshal.pivot),
    gold: () => brawler.toGlobal(brawler.pivot),
    jab: () => left.toGlobal(left.pivot),
    cross: () => right.toGlobal(right.pivot),
  };
}

void test('both noon gloves meet moving cheeks for four frames at 30 Hz on first contact and after the wreck settles', (t) => {
  for (const start of [0, 0.8, 1.33, 2.49, 3.4, 4.31]) {
    const { motion, pose, red, gold, jab, cross } = noonBout(t);
    motion.wreck(start);
    for (const at of [start, start + 0.8]) {
      motion.kick(at, -1);
      motion.kick(at, 1);
      for (let frame = 3; frame <= 6; frame++) {
        pose(at + frame / 30);
        assert.ok(distance(jab(), gold()) < 36);
        assert.ok(distance(cross(), red()) < 36);
        assert.ok(red().x < 855 && gold().x > 1000);
      }
    }
  }
});

void test('a repeated left kick keeps the noon glove on its target before the arm retracts', (t) => {
  const { motion, pose, jab, cross, red, gold } = noonBout(t);
  motion.wreck(0.8);
  motion.kick(0.8, -1);
  pose(0.95);
  const contact = jab();
  assert.ok(distance(contact, gold()) < 36);
  assert.ok(distance(cross(), red()) > 70);
  motion.kick(0.95, -1);
  pose(0.95);
  assert.ok(distance(contact, jab()) < 0.001);
  pose(1.49);
  assert.ok(distance(jab(), gold()) > 70);
});

void test('only landed kicks after the wreck dent the noon bell until the ninth puts it on the marshal', (t) => {
  const { motion, pose, part, stage } = visit(t, 24);
  const bell = part('bell');
  const skull = part('marshal');
  const gap = () =>
    distance(bell.toGlobal({ x: 49, y: 43 }), skull.toGlobal({ x: 39, y: 16 }));
  motion.kick(0.23, 1);
  motion.wreck(1);
  pose(1.87);
  assert.equal(bell.x, 922);
  assert.equal(bell.scale.y, 1);
  let thickness = bell.scale.y;
  for (let i = 0; i < 7; i++) {
    const time = 2 + 0.54 * i;
    motion.kick(time, i % 2 === 0 ? 1 : -1);
    pose(time + 0.48);
    assert.ok(bell.scale.y < thickness);
    assert.ok(gap() > 12);
    thickness = bell.scale.y;
  }
  motion.kick(6, -1);
  motion.kick(6, 1);
  pose(6);
  assert.ok(gap() > 12);
  pose(6.3);
  assert.ok(gap() < 0.001);
  pose(6.6);
  const x = skull.toGlobal({ x: 39, y: 39 }).x;
  motion.kick(7, 1);
  pose(7.18);
  assert.ok(skull.toGlobal({ x: 39, y: 39 }).x < x - 12);
  assert.ok(gap() < 0.001);
  stage.scale.x = -1;
  motion.frame(8, 3, FINALE_FIT[24].ridge - 0.01, 0);
  assert.equal(bell.x, 922);
  pose(13.74);
  assert.ok(gap() < 0.001);
  assert.equal(stage.getChildrenByLabel('bell', true).length, 1);
});

void test('the first chicken has a hinged jaw and grows a comb only after swallowing its bait', (t) => {
  const { motion, pose, part } = visit(t, 33);
  assert.equal(part('comb').scale.x, 0);
  motion.wreck(0.73);
  for (const time of [0.3, 1.34, 2.71]) {
    pose(time);
    assert.ok(
      distance(
        part('jawbone').toGlobal({ x: 68, y: 18 }),
        part('saurian').toGlobal({ x: 85, y: 65 }),
      ) < 0.0001,
    );
  }
  assert.equal(part('bait').scale.x, 0);
  assert.equal(part('comb').scale.x, 1);
});

void test('the pearl lands in the griddle before a kick lifts the yolk and its microphone together', (t) => {
  const { motion, pose, part } = visit(t, 34);
  motion.wreck(1);
  pose(1.62);
  assert.equal(part('aria').visible, true);
  pose(1.74);
  assert.equal(part('aria').visible, false);
  assert.equal(part('soloist').visible, true);
  motion.kick(2.01, 1);
  pose(2.14);
  const solo = part('soloist');
  assert.ok(solo.y < 416);
  assert.equal(part('mic').y, solo.y + 7);
  assert.ok(
    distance(
      part('mic').toGlobal({ x: 36, y: 60 }),
      part('elbow').toGlobal({ x: 0, y: 9 }),
    ) < 0.0001,
  );
});

void test('a broken hatchery changes only future deliveries and both kicks drive the same wheel', (t) => {
  const { motion, pose, stage, part } = visit(t, 35);
  const odd = () =>
    ['blockage', 'latrine', 'bomb', 'parcel'].filter((n) => part(n).visible);
  pose(0.94);
  motion.wreck(0.94);
  pose(1.11);
  assert.deepEqual(odd(), []);
  const n = stage.children.length;
  motion.kick(1.11, -1);
  motion.kick(1.11, 1);
  pose(1.37);
  assert.ok(part('axle').rotation < -3.1);
  assert.ok(
    distance(
      part('axle').toGlobal({ x: 42, y: 28 }),
      part('crank hand').toGlobal({ x: 14, y: 28 }),
    ) < 0.0001,
  );
  assert.deepEqual(odd(), ['latrine']);
  pose(7.13);
  assert.equal(stage.children.length, n);
});

void test('even the square cargo disappears under the delivery rail before a spinning corner reaches the lane', (t) => {
  const { motion, pose, part } = visit(t, 35);
  const parcel = part('parcel');
  motion.wreck(0);
  let seen = 0;
  for (let i = 0; i < 124; i++) {
    const at = i / 19;
    if (i % 9 === 0) motion.kick(at, 1);
    pose(at);
    if (parcel.visible) {
      seen++;
      assert.ok(parcel.getBounds().maxY < FINALE_FIT[35].ridge * 1024);
    }
  }
  assert.ok(seen > 60);
});

void test('the cuckoo doors hold both jambs while one landed kick winds only the far cog', (t) => {
  const { motion, pose, part } = visit(t, 36);
  motion.wreck(0.42);
  pose(1.17);
  const hour = part('cog');
  const minute = part('alarm');
  const hand = minute.rotation;
  const first = hour.rotation;
  motion.kick(1.17, 1);
  pose(1.47);
  assert.ok(Math.abs(hour.rotation - first - 0.441) < 0.0001);
  assert.ok(minute.rotation > hand);
  assert.ok(
    distance(part('west hatch').toGlobal({ x: 8, y: 87 }), { x: 832, y: 707 }) <
      0.0001,
  );
  assert.ok(
    distance(part('east hatch').toGlobal({ x: 102, y: 87 }), {
      x: 1036,
      y: 707,
    }) < 0.0001,
  );
});
