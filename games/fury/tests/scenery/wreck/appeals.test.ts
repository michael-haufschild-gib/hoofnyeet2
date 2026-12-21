import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../../src/sim/tuning';
import type { Painting } from '../../../src/view/scenery/painting';
import { marchingSheep } from '../../combat/entrants';
import { closeToPin, pieceOfShowground } from '../box-seat';
import { midwayScene } from '../workshop';
import { mountWreckStage } from './stage';

type Layer = Painting['view'];

function fittings(view: Layer, queen: boolean) {
  const find = (id: string) => pieceOfShowground(view, id);
  const prop = find(queen ? 'crown' : 'summons');
  const actor = find(queen ? 'soprano' : 'wig');
  const target = queen ? view.getChildrenByLabel('link', true)[6] : actor;
  if (!target) throw new Error('Missing seventh link');
  const socket = queen ? { x: 20.5, y: 12 } : { x: 20, y: 29 };
  const contact = queen ? { x: 39, y: 54 } : { x: 46, y: 48 };
  const distance = () => {
    const tip = target.toLocal(contact, prop);
    return Math.hypot(tip.x - socket.x, tip.y - socket.y);
  };
  return { prop, actor, distance };
}

async function appeal(t: TestContext, level: number) {
  const show = await mountWreckStage(t, level);
  marchingSheep(show.s, 12, -1);
  const queen = show.venue.level === 22;
  const fresh = () => {
    const { frame, painting } = show.fresh();
    return { frame, ...fittings(painting.view, queen) };
  };
  return { ...show, ...fittings(show.painting.view, queen), fresh };
}

for (const level of [22, 23, 47, 70]) {
  void test(`level ${level} ignores an air kick then catches the ninth landed prize on the moving link or wig`, async (t) => {
    const { frame, kick, prop, distance, fresh } = await appeal(t, level);
    for (let i = 0; i < 8; i++) kick(i * 60, i % 2 === 0 ? -1 : 1);
    kick(510, 1, false);
    frame(4.99);
    assert.equal(prop.visible, true);
    assert.ok(distance() > 16);
    kick(600, -1);
    frame(5.3);
    assert.ok(distance() > 12);
    frame(5.99);
    closeToPin(distance(), 0);
    const angle = prop.rotation;
    kick(720, 1);
    frame(6.16, 0);
    closeToPin(distance(), 0);
    assert.ok(Math.abs(prop.rotation - angle) > 0.15);
    frame(36);
    closeToPin(distance(), 0);
    const retry = fresh();
    retry.frame(36);
    assert.ok(retry.distance() > 20);
  });
}

for (const level of [22, 23] as const) {
  void test(`level ${level} carries each prior strike into the ninth catch even when its mirror skips the entire flight`, (t) => {
    const live = midwayScene(t, level, 1536);
    const other = midwayScene(t, level, 1536);
    const mark = fittings(live.rig.view, level === 22);
    const hidden = fittings(other.rig.view, level === 22);
    for (const show of [live, other]) show.rig.wreck(0.2);
    const idle = midwayScene(t, level, 1536);
    idle.rig.wreck(0.2);
    const baseline = fittings(idle.rig.view, level === 22);
    let tilt = 0;
    for (let i = 0; i < 9; i++) {
      const at = 1 + i * 0.5;
      for (const show of [live, other]) show.rig.kick(at, 1);
      live.frame(at + 0.44);
      if (i < 8) {
        idle.frame(at + 0.44);
        const fall = baseline.prop.rotation - mark.prop.rotation;
        assert.ok(fall > tilt + 0.04);
        tilt = fall;
      }
    }
    live.frame(5.94);
    other.rig.view.scale.x = -1;
    other.frame(5.94);
    closeToPin(mark.distance(), 0);
    closeToPin(hidden.distance(), 0);
    const a = mark.prop.getGlobalPosition();
    const b = hidden.prop.getGlobalPosition();
    closeToPin(a.x, -b.x);
    closeToPin(a.y, b.y);
  });
}

void test('last squawk trades height for sideways recoil but keeps its neck and crown on the singer until release', (t) => {
  const { rig, frame, find } = midwayScene(t, 22, 1536);
  const face = find('soprano');
  const crown = find('crown');
  const neck = find('royal spring');
  const position = () => {
    frame(1.15);
    const head = face.toGlobal(face.pivot);
    const tip = neck.toGlobal({ x: 63, y: 6 });
    closeToPin(tip.x, head.x);
    closeToPin(tip.y, head.y);
    const seat = face.toLocal({ x: 39, y: 54 }, crown);
    closeToPin(seat.x, 44);
    assert.ok(seat.y <= 20 && seat.y >= -6);
    return head.x;
  };
  rig.fitSky(-341 / 1024, 0.962);
  rig.wreck(0);
  rig.kick(1, -1);
  const left = position();
  rig.kick(1, 1);
  assert.ok(position() > left + 40);
});

for (const level of [70, 47]) {
  void test(`level ${level} keeps the prize and face inside the sky on a turn from windup through the catch`, async (t) => {
    const { frame, kick, fit, actor, prop, distance } = await appeal(t, level);
    const devices = [
      [320, 480],
      [320, 568],
      [390, 844],
      [568, 320],
      [844, 390],
      [1280, 720],
      [2280, 720],
      [430, 235],
    ] as const;
    let count = 0;
    for (let tick = 0; tick < 480; tick += 4) {
      if (tick % 36 === 0) kick(tick, ++count % 3 ? 1 : -1);
      for (const [width, height] of devices) {
        const { lane } = fit(width, height);
        frame(tick * STEP, tick % 8 === 0 ? 0 : 3);
        for (const part of [actor, prop]) {
          if (!part.visible) continue;
          const b = part.getBounds();
          const label = [part.label, tick, width, height, b.minY, b.maxY].join(
            ' ',
          );
          assert.ok(b.minY >= 0 && b.maxY <= lane, label);
          assert.ok(b.minX >= 0 && b.maxX < width, label);
        }
        if (tick > 392) closeToPin(distance(), 0);
        if (width === 844 && tick > 392) {
          assert.ok(prop.getBounds().minX > 535);
        }
      }
    }
  });
}
