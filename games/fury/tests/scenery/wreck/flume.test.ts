import assert from 'node:assert/strict';
import test from 'node:test';
import { STEP } from '../../../src/sim/tuning';
import { hitLabelArea } from '../../../src/view/controls/layout';
import type { Painting } from '../../../src/view/scenery/painting';
import { marchingSheep } from '../../combat/entrants';
import { closeToPin, pieceOfShowground } from '../box-seat';
import { midwayScene } from '../workshop';
import { mountWreckStage } from './stage';

function fittings(view: Painting['view']) {
  const tower =
    view.label === 'Dead Man’s Flume'
      ? view
      : pieceOfShowground(view, 'Dead Man’s Flume');
  const skull = tower.getChildByLabel('skull');
  if (!skull) throw new Error('Missing socket skull');
  const duck = pieceOfShowground(tower, 'duck');
  const cap = tower.getChildByLabel('cap');
  if (!cap) throw new Error('Missing flume cap');
  const tube = pieceOfShowground(tower, 'abandoned tube');
  const rescue = () => {
    for (const part of [skull, tube, duck, cap])
      assert.equal(part.visible, true);
    const chin = tube.toLocal({ x: 35, y: 60 }, skull);
    closeToPin(chin.x, 8);
    closeToPin(chin.y, 0);
    const brim = duck.toLocal(cap.pivot, cap);
    closeToPin(brim.x, 26);
    closeToPin(brim.y, 11);
  };
  return { skull, duck, cap, tube, rescue };
}

for (const level of [18, 42]) {
  void test(`level ${level} works the duck out of the teeth, catches the lifeguard on the ninth connection and promotes the duck`, async (t) => {
    const { s, frame, painting, kick, fresh } = await mountWreckStage(t, level);
    const { skull, duck, cap, tube, rescue } = fittings(painting.view);
    marchingSheep(s, 15, -1);
    let lip = 1021;
    let head = 0.75;
    for (let i = 0; i < 8; i++) {
      kick(72 * i, i % 2 === 0 ? -1 : 1);
      frame(0.6 * i + 0.59);
      assert.ok(tube.x > lip + 4);
      assert.ok(skull.scale.y > head + 0.02);
      lip = tube.x;
      head = skull.scale.y;
    }
    kick(540, 1, false);
    frame(4.99);
    closeToPin(tube.x, lip);
    assert.ok(skull.x < 1000);
    kick(600, -1);
    frame(5.35);
    assert.ok(tube.x > lip + 32);
    assert.ok(skull.x > 1000);
    frame(5.42);
    assert.ok(Math.cos(skull.rotation) < -0.95);
    assert.ok(cap.y < skull.y - 30);
    frame(5.76);
    assert.ok(duck.toLocal(cap.pivot, cap).y < -8);
    frame(6.22);
    rescue();
    const height = tube.y;
    kick(780, 1);
    frame(6.65, 0);
    assert.ok(tube.y < height - 5);
    rescue();
    frame(30);
    rescue();
    const retry = fresh();
    retry.frame(30);
    assert.equal(retry.find('abandoned tube').visible, false);
    assert.equal(
      pieceOfShowground(retry.find('lifeguard'), 'skull').scale.y,
      0.77,
    );
  });
}

void test('a double kick springs a charged flume only once and a missed flight leaves the same rider in the reflected ring', (t) => {
  const first = midwayScene(t, 18, 1536);
  const mirror = midwayScene(t, 18, 1536);
  const still = midwayScene(t, 18, 1536);
  const actors = fittings(first.rig.view);
  const other = fittings(mirror.rig.view);
  mirror.rig.view.scale.x = -1;
  for (const r of [first, mirror, still]) r.rig.wreck(1);
  for (let i = 0; i < 5; i++) {
    const time = 1 + i * 0.12;
    for (const r of [first, mirror]) {
      r.rig.kick(time, 1);
      r.rig.kick(time, -1);
    }
    first.frame(time + 0.06);
  }
  for (let tick = 190; tick <= 394; tick++) first.frame(tick * STEP);
  for (const r of [mirror, still]) r.frame(394 * STEP);
  actors.rescue();
  other.rescue();
  const jets = first.rig.view.getChildrenByLabel('jet');
  const idle = still.rig.view.getChildrenByLabel('jet');
  assert.deepEqual(
    jets.map((j) => j.visible),
    [true, false, true, false, true, false],
  );
  assert.ok(jets.some((j, i) => j.visible && j.x > (idle[i]?.x ?? 2000) + 20));
  for (const name of ['skull', 'tube', 'duck', 'cap'] as const) {
    const a = actors[name].getGlobalPosition();
    const b = other[name].getGlobalPosition();
    closeToPin(a.x, -b.x);
    closeToPin(a.y, b.y);
  }
});

void test('the flume keeps both faces and one flying cap above the lane through the handoff and a phone turn', async (t) => {
  const { frame, painting, fit } = await mountWreckStage(t, 66);
  const { skull, cap, duck, tube, rescue } = fittings(painting.view);
  const spray = pieceOfShowground(painting.view, 'spray');
  const guard = (layout: ReturnType<typeof fit>) => {
    const { board, ui } = layout;
    const splash = spray.getBounds();
    const { payTop, payHeight } = hitLabelArea(layout, layout.cx + 1, 'below');
    for (const p of [
      skull.getGlobalPosition(),
      duck.toGlobal({ x: 20, y: 15 }),
      cap.toGlobal({ x: 21, y: 22 }),
    ]) {
      assert.ok(p.x < board.weaponStart || p.y > board.gaugeY + 12 * ui);
      assert.ok(p.y < splash.minY || p.x < splash.minX || p.x > splash.maxX);
      // The four-digit purse and coin strokes reach 8 px below centre at 320 × 568.
      if (layout.portrait) assert.ok(p.y > payTop + payHeight / 2 + 10 * ui);
    }
    rescue();
  };
  for (let i = 0; i < 9; i++) {
    frame(0.25 * i);
    painting.strike(-1);
  }
  const sizes = [
    [320, 568],
    [390, 844],
    [320, 852],
    [568, 320],
    [844, 390],
    [854, 248],
    [1280, 720],
  ] as const;
  for (let tick = 240; tick <= 510; tick += 3) {
    for (const [width, height] of sizes) {
      const layout = fit(width, height);
      frame(tick * STEP, tick % 2 === 0 ? 3 : 0);
      for (const part of [skull, cap, duck, tube]) {
        const b = part.getBounds();
        const label = [
          part.label,
          width,
          tick,
          b.minX,
          b.minY,
          b.maxX,
          b.maxY,
        ].join(' ');
        assert.ok(b.minY >= 0 && b.maxY <= layout.lane, label);
        assert.ok(b.minX >= 0 && b.maxX < width, label);
      }
      if (tick >= 360) guard(layout);
    }
    if (tick === 390 || tick === 423) painting.strike(-1);
    if (tick === 402 || tick === 423) painting.strike(1);
  }
});
