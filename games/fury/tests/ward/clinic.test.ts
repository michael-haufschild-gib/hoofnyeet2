import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Litter } from '../../src/view/arena/litter';
import { SafetySign } from '../../src/view/arena/sign';
import { PonyView } from '../../src/view/pony-view';
import { fitLayout } from '../../src/view/stage';
import { FeverWard } from '../../src/view/ward/clinic';
import { findPerformer } from '../headliners/rehearsal';
import { letteringCanvas } from '../support/lettering';
import { isPaintedSprite, theatre } from '../support/theatre';

async function clinic(t: TestContext) {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  await art.prepareStop(standardRoute(), 15);
  const stage = new Litter().view;
  const sign = new SafetySign();
  sign.reset(false);
  const ward = new FeverWard(art, sign);
  assert.equal(sign.view.visible, true);
  const pony = new PonyView(art);
  stage.addChild(pony.view, sign.view);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  const layout = fitLayout({
    width: 320,
    height: 568,
    safe: { top: 0, left: 0, right: 0, bottom: 0 },
    dpr: 2,
  });
  function draw(tick: number) {
    const dt = (tick - s.step) * STEP;
    s.step = tick;
    s.time = tick * STEP;
    sign.update(s.time, 0, layout);
    pony.update(s, s.time, dt, layout.zoom);
    return ward.frame(pony.view, s, s.time);
  }
  const count = () =>
    sign.view
      .getChildrenByLabel('severed foot', true)
      .filter((sole) => sole.visible).length;
  const punt = (side: 1 | -1) => {
    const ev = { type: 'kick', grade: 'perfect', side, d: 101, y: 4 } as const;
    s.pony.aim = side;
    s.pony.lastKick = { at: s.time, side, grade: ev.grade, y: ev.y };
    pony.kick(s, ev);
    ward.measure(ev, s.time, stage);
  };
  t.after(() => {
    stage.destroy({ children: true, context: true, style: true });
    pony.shadow.destroy({ context: true });
  });
  draw(0);
  return { ward, sign, pony, draw, punt, s, count };
}

void test('three kicks including a simultaneous pair land three severed feet and fire the sanitiser once across skipped frames', async (t) => {
  const { ward, sign, draw, punt, count } = await clinic(t);
  const plunger = findPerformer(sign.view, 'plunger');
  const start = plunger.y;
  assert.equal(count(), 0);
  punt(-1);
  punt(1);
  assert.equal(draw(15), false);
  assert.equal(count(), 2);
  punt(1);
  draw(62);
  assert.equal(count(), 3);
  const soles = sign.view.getChildrenByLabel('severed foot', true);
  assert.deepEqual(
    soles.map((p) => p.x),
    [-48, 0, 48],
  );
  assert.equal(draw(131), false);
  assert.ok(plunger.y > start + 8);
  assert.equal(draw(182), true);
  assert.equal(draw(182), false);
  punt(-1);
  draw(245);
  assert.equal(count(), 0);
  draw(450);
  punt(1);
  draw(455);
  assert.equal(count(), 1);
  sign.reset(false);
  assert.equal(sign.view.visible, true);
  ward.dispose();
  assert.equal(sign.view.visible, false);
  assert.equal(sign.view.getChildByLabel('covid ward'), null);
  assert.equal(sign.view.children.filter((part) => part.visible).length, 6);
});

void test('Buttercup keeps the blue mask under the eyes when she turns and changes coat then leaves it in the ward', async (t) => {
  const { ward, pony, draw, punt, s } = await clinic(t);
  const mask = findPerformer(pony.view, 'ward mask');
  const eye = findPerformer(pony.view, 'eye');
  assert.equal(mask.parent?.label, 'fringe');
  assert.ok(isPaintedSprite(mask));
  const pulled = mask.scale.y;
  for (let tick = 1; tick <= 84; tick++) {
    if (tick % 21 === 1) punt(tick % 42 === 1 ? -1 : 1);
    if (tick === 48) s.tally.style = 30;
    draw(tick);
    assert.equal(findPerformer(pony.view, 'ward mask'), mask);
    assert.ok(mask.y > eye.y);
    // The lip stays behind the pleats, clear of the hollow in the loop.
    const lip = mask.toLocal({ x: 16, y: 9 }, mask.parent ?? undefined);
    const u = lip.x + 144 * mask.anchor.x;
    const v = lip.y + 144 * mask.anchor.y;
    assert.ok(u >= 30 && u <= 85 && v >= 43 && v <= 100);
    const loop = mask.localTransform.apply({
      x: 126 - 144 * mask.anchor.x,
      y: 40 - 144 * mask.anchor.y,
    });
    assert.ok(Math.hypot(loop.x + 4, loop.y - 0.5) < 0.25);
    assert.equal(mask.texture.frame.x, 144);
  }
  assert.notEqual(mask.scale.y, pulled);
  ward.dispose();
  assert.equal(mask.destroyed, true);
  assert.equal(eye.destroyed, false);
});
