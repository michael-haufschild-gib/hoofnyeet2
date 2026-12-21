import assert from 'node:assert/strict';
import test from 'node:test';
import { STEP } from '../../../src/sim/tuning';
import { marchingSheep } from '../../combat/entrants';
import { closeToPin } from '../box-seat';
import { midwayScene } from '../workshop';
import { mountWreckStage } from './stage';

const knot = { x: 90, y: 67 };

void test('the grill customer lifts the same hot dog another notch after each landed blow settles', (t) => {
  const { rig, frame, find } = midwayScene(t, 21, 1536);
  const food = find('banger');
  const hand = find('bone');
  rig.kick(0, -1);
  rig.wreck(0.2);
  frame(1);
  let reach = hand.rotation;
  for (let i = 0; i < 8; i++) {
    const at = 1 + i * 0.6;
    rig.kick(at, i % 2 ? -1 : 1);
    frame(at + 0.5);
    assert.ok(hand.rotation > reach + 0.1);
    reach = hand.rotation;
    assert.equal(find('rare').visible, true);
    const grip = hand.toLocal(knot, food);
    closeToPin(grip.x, 22);
    closeToPin(grip.y, 39);
  }
  assert.equal(rig.view.getChildrenByLabel('banger', true).length, 1);
});

void test('the return grill ignores a whiff then flips the ninth helping into teeth that puff fire on later hits', async (t) => {
  const { find, kick, s, frame, fresh, venue } = await mountWreckStage(t, 45);
  assert.equal(venue.level, 21);
  marchingSheep(s, 12, -1);
  const jaw = find('jaw');
  const food = find('banger');
  const mouth = () => jaw.toLocal(knot, food);
  for (let i = 0; i < 8; i++) kick(i * 60, i % 2 ? -1 : 1);
  kick(510, 1, false);
  frame(4.95);
  assert.equal(find('rare').visible, true);
  assert.ok(mouth().x < 3);
  const flame = find('afterburner');
  assert.equal(flame.visible, false);
  const before = food.toGlobal(knot);
  kick(600, -1);
  frame(5.27);
  const thrown = food.toGlobal(knot);
  assert.ok(thrown.x > before.x + 7 && thrown.y < before.y - 8);
  assert.equal(flame.visible, false);
  const latched = () => {
    closeToPin(mouth().x, 15);
    closeToPin(mouth().y, 18);
    assert.equal(flame.visible, true);
    const lit = food.toLocal(flame.pivot, flame);
    closeToPin(lit.x, 8);
    closeToPin(lit.y, 18);
  };
  frame(5.57);
  latched();
  const spark = flame.scale.y;
  frame(5.7);
  assert.ok(spark > 0 && spark < flame.scale.y / 3);
  frame(6);
  latched();
  const idle = flame.scale.y;
  kick(720, 1);
  frame(6.16, 0);
  latched();
  assert.ok(flame.scale.y > idle + 0.25);
  frame(28);
  latched();
  const retry = fresh();
  retry.frame(28);
  assert.equal(retry.find('well done').visible, false);
  assert.equal(retry.find('afterburner').visible, false);
});

void test('a burst of simultaneous legs still flips one sausage when a mirrored grill skips the entire meal', (t) => {
  const live = midwayScene(t, 21, 1536);
  const hidden = midwayScene(t, 21, 1536);
  hidden.rig.view.scale.x = -1;
  for (const stage of [live, hidden]) {
    stage.rig.wreck(1);
    for (let i = 0; i < 5; i++) {
      stage.rig.kick(1 + i * 0.055, -1);
      stage.rig.kick(1 + i * 0.055, 1);
    }
  }
  live.frame(1.72);
  assert.equal(live.find('afterburner').visible, false);
  live.frame(2.4);
  hidden.frame(2.4);
  for (const part of ['skull', 'jaw', 'panic', 'afterburner']) {
    const a = live.find(part).getGlobalPosition();
    const b = hidden.find(part).getGlobalPosition();
    closeToPin(a.x, -b.x);
    closeToPin(a.y, b.y);
  }
  assert.equal(hidden.find('afterburner').visible, true);
});

void test('turning the phone keeps the grill flip, customer and lit tip in the sky at both effect tiers', async (t) => {
  const { fit, find, frame, painting } = await mountWreckStage(t, 21);
  const parts = ['skull', 'jaw', 'banger', 'panic', 'afterburner'].map(find);
  const sizes = [
    [320, 480],
    [320, 568],
    [320, 768],
    [390, 844],
    [430, 235],
    [568, 320],
    [844, 390],
    [854, 248],
    [1280, 720],
    [2280, 720],
  ] as const;
  for (let tick = 0; tick <= 840; tick += 4) {
    if (tick >= 240 && tick % 40 === 0) {
      frame(tick * STEP);
      painting.strike(tick % 80 === 0 ? 1 : -1);
    }
    for (const [width, height] of sizes) {
      const { lane } = fit(width, height);
      frame(tick * STEP, tick % 8 === 0 ? 0 : 3);
      for (const part of parts) {
        if (!part.visible || !part.parent?.visible) continue;
        const { minX, minY, maxX, maxY } = part.getBounds();
        const label = [
          part.label,
          tick,
          width,
          height,
          minX,
          minY,
          maxX,
          maxY,
        ].join(' ');
        assert.ok(
          minY >= 0 && maxY <= lane && minX >= 0 && maxX <= width,
          label,
        );
      }
    }
  }
});

for (const [width, height] of [
  [854, 248],
  [568, 320],
] as const) {
  void test(`the level 45 customer clears both AUTO rails and stays hooked on the kettle at ${width} by ${height}`, async (t) => {
    const { fit, find, frame, painting } = await mountWreckStage(t, 45);
    const { board } = fit(width, height);
    // Opening strokes of seed 163819, including the last scoop, catch and first two puffs.
    const strikes = [
      -289, -325, -422, 515, -650, 675, -697, -809, -861, 1062, -1135,
    ];
    const skull = find('skull');
    const tip = find('afterburner');
    const face = find('panic');
    const rim = find('embers');
    const ribs = find('ribs');
    for (const tick of [856, 892, 948, 1020, 1080, 1176, 5340]) {
      while (strikes.length && Math.abs(strikes[0] ?? 0) <= tick) {
        const stamp = strikes.shift() ?? 0;
        frame(Math.abs(stamp) * STEP);
        painting.strike(stamp < 0 ? -1 : 1);
      }
      frame(tick * STEP);
      assert.ok(
        skull.getBounds().width >= (width > 800 ? 34 : 26),
        String(tick),
      );
      const rail = tick >= 3000 ? board.bout : board;
      for (const part of [skull, face, tip]) {
        if (!part.visible) continue;
        const b = part.getBounds();
        const beyond = b.maxX < rail.weaponStart || b.minX > rail.beforePause;
        assert.ok(
          beyond || b.minY >= rail.gaugeY + 12,
          part.label + ' at ' + tick,
        );
      }
      const hook = rim.toLocal({ x: 29, y: 52 }, ribs);
      assert.ok(hook.y > 0 && hook.y < 20 && hook.x > 110 && hook.x < 200);
      assert.equal(tip.visible, tick > 900);
    }
  });
}

void test('rapid blows keep the spinning banger over the coals upright and against the bowl after a turn', async (t) => {
  const { fit, frame, find, painting } = await mountWreckStage(t, 21);
  fit(844, 390);
  const sausage = find('banger');
  const eye = find('panic');
  const grate = find('embers');
  const seat = find('hot seat');
  const grill = find('Ash Wednesday');
  for (let tick = 187; tick <= 374; tick++) {
    frame(tick * STEP);
    if (tick % 17 === 0) painting.strike(-1);
    if (tick < 323) continue;
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [854, 248],
    ] as const) {
      fit(width, height);
      frame(tick * STEP);
      assert.ok(sausage.getBounds().minY >= 0, String(tick));
      const y = eye.getGlobalPosition().y;
      const lip = grate.getBounds();
      const inFront = grill.getChildIndex(seat) > grill.getChildIndex(grate);
      assert.equal(inFront, width > height);
      if (width < height) assert.ok(y < lip.minY);
      else assert.ok(y >= lip.minY && y <= lip.maxY);
    }
  }
});
