import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { NAPALM, specialReach } from '../../src/sim/combat/special';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { Bombers } from '../../src/view/encores/napalm';
import { PainTrain } from '../../src/view/encores/runaway';
import { Trojans } from '../../src/view/encores/trojan';
import { laneDepth, laneRise } from '../../src/view/players/runway';

const CAST = { trojan: Trojans, napalm: Bombers, runaway: PainTrain };

function scene(t: TestContext, id: keyof typeof CAST) {
  const stage = new Litter().view;
  const art = new FuryArt();
  const act = new CAST[id](stage, art);
  const part = (label: string, left = false) => {
    const lane = act.view.getChildByLabel(left ? 'left' : 'right');
    const joint = lane?.getChildByLabel(label, true);
    if (!joint) throw new Error('Missing ' + label);
    return joint;
  };
  const pose = (time: number, span = 290, left = 0, right = 0) => {
    const reach = specialReach(id, time);
    const depth = laneDepth(span, reach);
    act.pose(time, reach, span, left, right);
    return { x: reach - depth, rise: laneRise(depth) };
  };
  t.after(() => {
    stage.destroy({ children: true });
    art.dispose();
  });
  return { pose, part, act };
}

void test('Trojan Arse opens its hatches, deploys infantry from the carriage door and responds to the tapped side', (t) => {
  const { part, pose, act } = scene(t, 'trojan');
  act.view.visible = true;
  pose(0.05);
  const door = part('drawbridge');
  const troopers = act.view.getChildrenByLabel('legionary', true);
  assert.ok(door.scale.x > 0);
  assert.equal(troopers.filter((r) => r.visible).length, 0);
  pose(0.15);
  assert.equal(troopers.filter((r) => r.visible).length, 2);
  assert.equal(part('legionary').x, part('gift horse').x);
  const { x } = pose(0.53, 290);
  assert.ok(door.scale.x < 0);
  assert.equal(troopers.filter((r) => r.visible).length, 6);
  assert.equal(part('cannonball').x, x - 6);
  assert.ok(x < specialReach('trojan', 0.53) - 35);
  const cavalry = part('ram').rotation;
  const gait = part('sandal').rotation;
  const sword = part('gladius').rotation;
  pose(0.53, 290, 1, 0);
  assert.equal(part('ram').rotation, cavalry);
  assert.ok(part('ram', true).rotation > cavalry + 0.12);
  pose(0.59);
  assert.ok(Math.abs(gait - part('sandal').rotation) > 0.15);
  assert.ok(Math.abs(sword - part('gladius').rotation) > 0.18);
  pose(0.77);
  assert.ok(part('front axle').y < -112);
  assert.ok(part('legionary').y < -87);
});

void test('each screaming chilli leaves the tub, vanishes on contact and ignites the correct bank on a phone or desktop', (t) => {
  const { part, pose, act } = scene(t, 'napalm');
  act.view.visible = true;
  const chilli = part('warhead');
  for (const span of [290, 610]) {
    for (const [tick, radius] of NAPALM) {
      pose(tick - 0.18, span);
      assert.equal(chilli.visible, true);
      assert.equal(chilli.x, part('bathtub').x);
      assert.equal(chilli.y, part('bathtub').y + 29);
      pose(tick - 0.001, span);
      const x = chilli.x;
      const y = chilli.y;
      const depth = laneDepth(span, radius);
      pose(tick, span);
      assert.equal(chilli.visible, false);
      const plume = part('pepper spray');
      assert.equal(plume.alpha, 1);
      assert.equal(plume.x, radius - depth);
      assert.equal(plume.y, 3 - laneRise(depth));
      assert.ok(Math.abs(plume.x - x) < 1);
      assert.ok(Math.abs(plume.y - y - 39) < 2);
      assert.equal(part('squawk').visible, false);
    }
  }
  pose(0.46, 290, 0, 1);
  assert.equal(part('squawk').visible, true);
  assert.equal(part('squawk', true).visible, false);
  pose(0.85);
  assert.ok(part('ejector seat').x > 95);
  assert.ok(part('ejector seat').rotation > 2);
  assert.ok(part('aerofoil').rotation < 0);
  assert.ok(Math.abs(part('flying ace').x - part('aerofoil').x) < 6);
});

void test('the train nose holds the actual strike line through derailment as the driver and wheels go flying', (t) => {
  const { part, pose, act } = scene(t, 'runaway');
  act.view.visible = true;
  const plough = part('cowcatcher');
  for (const width of [290, 480, 850])
    for (const time of [0, 0.18, 0.35, 0.61, 0.7, 0.84, 0.96]) {
      const { x, rise } = pose(time, width);
      const point = plough.toGlobal({ x: 0, y: 0 });
      assert.ok(Math.abs(point.x - x) < 0.002);
      assert.ok(
        Math.abs(point.y + rise + 18 * part('locomotive').scale.x) < 0.002,
      );
      assert.ok(
        Math.abs(part('cowcatcher', true).toGlobal({ x: 0, y: 0 }).x + x) <
          0.002,
      );
    }
  for (const time of [0.05, 0.15, 0.21, 0.33]) {
    pose(time);
    for (const rail of act.view.getChildrenByLabel('sleeper', true)) {
      if (!rail.visible) continue;
      const halfWidth = rail.width / (2 * rail.scale.x);
      assert.ok(rail.toGlobal({ x: halfWidth, y: 0 }).y < 12);
    }
  }
  pose(0.21);
  assert.equal(part('crossing').alpha, 1);
  assert.equal(part('tender').alpha, 0);
  const ring = part('ticket punch').rotation;
  const jaw = part('chatter').rotation;
  pose(0.21, 290, 0, 1);
  assert.ok(part('ticket punch').rotation < ring - 0.35);
  assert.ok(part('chatter').rotation > jaw + 0.15);
  const rod = part('piston rod');
  for (const time of [0.1, 0.25, 0.41, 0.66]) {
    pose(time);
    for (const side of [-1, 1]) {
      const wheel = part(side < 0 ? 'driver' : 'bogie');
      const crank = wheel.toGlobal({ x: 11 / wheel.scale.x, y: 0 });
      const hole = rod.toGlobal({
        x: ((43.5 / 144) * side * rod.width) / rod.scale.x,
        y: ((2.5 / 144) * side * rod.height) / rod.scale.y,
      });
      assert.ok(Math.abs(crank.x - hole.x) < 0.15);
      assert.ok(Math.abs(crank.y - hole.y) < 0.15);
    }
  }
  assert.equal(part('crossing').alpha, 0);
  assert.equal(part('driver').y, -6);
  pose(0.85);
  assert.equal(part('driver').y, -117);
  assert.ok(part('conductor').y < -145);
  assert.ok(part('tender').y < -159);
  assert.ok(part('tender').toGlobal({ x: 0, y: 0 }).x > 40);
  const skulls = part('tender').getChildrenByLabel('stowaway');
  assert.equal(skulls.length, 2);
  assert.ok(skulls.every((k) => k.y < -80 && Math.abs(k.rotation) > 3.7));
});

function joints(root: Litter['view'], into: number[]) {
  for (const c of root.children) {
    into.push(c.visible ? 1 : 0);
    if (!c.visible) continue;
    into.push(c.alpha, c.rotation, c.scale.x, c.scale.y, c.x, c.y);
    joints(c, into);
  }
}

void test('paused, jumped and restarted salvos reuse their original joints and land in the same pose as sequential draws', (t) => {
  for (const id of ['trojan', 'napalm', 'runaway'] as const) {
    const { act, pose } = scene(t, id);
    assert.equal(act.view.visible, false);
    act.view.visible = true;
    const pair = act.view.children.slice();
    assert.deepEqual(
      pair.map((c) => c.scale.x),
      [-1, 1],
    );
    for (const frame of [0.07, 0.39, 0.57, 0.83, 0.97]) {
      for (let tick = 0; tick < frame * 100; tick++) pose(tick / 100);
      pose(frame);
      const sequential: number[] = [];
      joints(act.view, sequential);
      pose(frame);
      const paused: number[] = [];
      joints(act.view, paused);
      assert.deepEqual(paused, sequential, id);
      for (const offset of [0.99, 0.02]) {
        pose(offset, 620, 1, 1);
        pose(frame);
        const direct: number[] = [];
        joints(act.view, direct);
        assert.equal(act.view.children[0], pair[0]);
        assert.equal(act.view.children[1], pair[1]);
        assert.deepEqual(direct, sequential, id);
      }
    }
  }
});

void test('both Pain Train drivers clear the broad saddle and the hat stack before the bell and stay on the rails until ejection', (t) => {
  const { part, pose, act } = scene(t, 'runaway');
  act.view.visible = true;
  // Behind the visor, between the eyes, in pixels above the hinge.
  const eyes = { x: 17, y: -23 };
  for (const span of [290, 380, 570]) {
    for (const tap of [0, 1]) {
      for (let tick = 0; tick <= 84; tick++) {
        pose(tick / 120, span, tap, 1 - tap);
        for (const side of [-1, 1]) {
          const cab = part('conductor', side < 0);
          const eye = cab.toGlobal(eyes);
          assert.ok(side * eye.x > 94, 'cab behind Buttercup at tick ' + tick);
          assert.ok(side * eye.x < span - 20);
          assert.ok(eye.y > -258 && eye.y < -90);
          const nose = part('cowcatcher', side < 0);
          const tip = nose.toGlobal({ x: 0, y: 0 });
          // The heel rivet is 56 px behind and 4 px below the red point.
          const heel = nose.toGlobal({
            x: -56 / nose.scale.x,
            y: 4 / nose.scale.y,
          });
          assert.ok(Math.abs(heel.y - tip.y) < 20, 'plough turned edge on');
        }
      }
    }
  }
});
