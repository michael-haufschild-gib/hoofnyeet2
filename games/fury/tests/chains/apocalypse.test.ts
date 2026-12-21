import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { commandShow } from '../../src/sim/types/command';
import { STEP } from '../../src/sim/tuning';
import { EndShow } from '../../src/view/footwork/end/show';
import { liveCommand } from '../moves/fixture';

async function lastDay(t: TestContext) {
  const { art } = await liveCommand(t, null);
  const stage = new EndShow(art);
  t.after(() => stage.dispose());
  const part = (name: string) => {
    const item = stage.view.getChildByLabel(name, true);
    if (!item) assert.fail('Missing ' + name);
    return item;
  };
  const draw = (tick: number) =>
    stage.draw(tick * STEP, 540, 500, { ground: 405, zoom: 1 });
  return { stage, part, draw, face: art.actor('sheep') };
}

void test('the golfer putts an eye into a black hole over each live target and goes down the same hole himself', async (t) => {
  const { stage, part, draw, face } = await lastDay(t);
  for (const side of [-1, 1] as const) {
    stage.start('LRXRR.RR', side);
    for (const [i, blow] of commandShow('LRXRR.RR').strikes.entries()) {
      const x = 270 - side * (i === 0 ? 105 : 193);
      const y = i === 0 ? 345 : 284;
      stage.hit(x, y, 84, face, i);
      draw(blow.tick);
      const shadow = part('accretion');
      const eye = part(i === 0 ? 'first putt' : 'second putt');
      const cup = shadow.getGlobalPosition();
      const ball = eye.getGlobalPosition();
      assert.ok(Math.hypot(cup.x - x, cup.y - y) < 43);
      assert.ok(Math.hypot(ball.x - cup.x, ball.y - cup.y) < 32);
      assert.ok(shadow.width > 260);
    }
    draw(259);
    const golfer = part('mole golfer');
    const end = part('accretion').getGlobalPosition();
    const last = golfer.getGlobalPosition();
    assert.ok(Math.hypot(last.x - end.x, last.y - end.y) < 52);
    assert.ok(golfer.scale.y < 0.31);
    assert.equal(draw(317), true);
    assert.equal(draw(319), false);
    assert.equal(stage.view.visible, false);
  }
});

void test('each conker closes on the struck sheep and pinches it out of the collision between the moon and the skull', async (t) => {
  const { stage, part, draw, face } = await lastDay(t);
  for (const side of [-1, 1] as const) {
    stage.start('LRXRR.LL', side);
    for (const [i, hit] of commandShow('LRXRR.LL').strikes.entries()) {
      const x = 270 - side * hit.side * (90 + 53 * i);
      const y = 367 - 37 * i;
      stage.hit(x, y, 84, face, i);
      draw(hit.tick);
      const head = part('conker skull').getGlobalPosition();
      const moon = part(
        hit.side === -1 ? 'west moon' : 'east moon',
      ).getGlobalPosition();
      assert.ok(Math.hypot(head.x - x, head.y - y) < 65);
      assert.ok(Math.hypot(moon.x - x, moon.y - y) < 66);
      assert.ok(Math.hypot(head.x - moon.x, head.y - moon.y) < 114);
      draw(hit.tick + 5);
      const guest = stage.view.getChildrenByLabel('launched guest', true)[i];
      if (!guest) assert.fail('Missing conker passenger');
      assert.ok(Math.abs(guest.scale.x) < Math.abs(guest.scale.y) * 0.78);
    }
  }
});

void test('both arcs of Dino Denial strike the marked bodies and the last rock actually splits across the two lanes', async (t) => {
  const { stage, part, draw, face } = await lastDay(t);
  for (const side of [-1, 1] as const) {
    stage.start('LRXRR.LLR', side);
    for (const [i, hit] of commandShow('LRXRR.LLR').strikes.entries()) {
      const x = 270 - side * (i === 1 ? 187 : -97);
      const y = [361, 280, 334][i] ?? 334;
      stage.hit(x, y, 85, face, i);
      if (i === 2) stage.hit(270 - side * 139, 381, 51, face, i);
      draw(hit.tick);
      const rock = part('angry meteor').getGlobalPosition();
      assert.ok(Math.hypot(rock.x - x, rock.y - y) < 59);
      if (i !== 1) {
        const rump = part('surprised dinosaur').toGlobal({ x: 72, y: 10 });
        assert.ok(Math.hypot(rump.x - x, rump.y - y) < 37);
      }
      if (i === 2) {
        const chip = part('meteor twin');
        const splinter = chip.getGlobalPosition();
        assert.ok(
          Math.hypot(splinter.x - (270 - side * 139), splinter.y - 381) < 30,
        );
        assert.ok(chip.height > 41);
      }
    }
  }
});

void test('the beak closes on the actual passenger, lifts that face and squashes it between the two halves', async (t) => {
  const { stage, part, draw, face } = await lastDay(t);
  for (const side of [-1, 1] as const) {
    stage.start('LRXRR.LRL', side);
    for (const [i, hit] of commandShow('LRXRR.LRL').strikes.entries()) {
      const x = 270 - side * (i === 2 ? 152 : -111 - i * 65);
      const y = 358 - i * 15;
      stage.hit(x, y, 91, face, i);
      draw(hit.tick);
      const upper = part('upper beak');
      const lower = part('lower beak');
      const at = upper.getGlobalPosition();
      assert.ok(Math.hypot(x - at.x, y - at.y) < 36);
      assert.deepEqual(lower.getGlobalPosition(), at);
      draw(hit.tick + 16);
      const guest = stage.view.getChildrenByLabel('launched guest', true)[i];
      if (!guest) assert.fail('Missing meal');
      const point = guest.getGlobalPosition();
      assert.ok(y - point.y > 23);
      assert.ok(
        Math.hypot(
          upper.getGlobalPosition().x - point.x,
          upper.getGlobalPosition().y - point.y,
        ) < 47,
      );
      assert.ok(Math.abs(guest.scale.y) < 0.69 * Math.abs(guest.scale.x));
    }
  }
});

void test('Factory Reset hooks both flanks, threads each casualty to the moving zip and never reels in a surviving boss', async (t) => {
  const { stage, part, draw, face } = await lastDay(t);
  const tick = commandShow('LRXRR.RX').ticks - 1;
  const stitches = () =>
    stage.view.getChildrenByLabel('live stitch', true).filter((p) => p.visible);
  for (const side of [-1, 1] as const) {
    stage.start('LRXRR.RX', side);
    draw(tick);
    assert.equal(stitches().length, 0);
    stage.hit(77, 281, 196, undefined, 0);
    draw(tick);
    assert.equal(stitches().length, 0);
    stage.hit(270 + side * 136, 353, 95, face, 0);
    stage.hit(270 - side * 201, 312, 113, face, 0);
    draw(tick);
    assert.equal(stitches().length, 2);
    const heart = part('racing heart').getGlobalPosition();
    const brain = part('brain drain').getGlobalPosition();
    assert.ok(Math.hypot(heart.x - (270 + side * 136), heart.y - 353) < 2);
    assert.ok(Math.hypot(brain.x - (270 - side * 201), brain.y - 312) < 2);
    for (const after of [0, 9, 22, 31]) {
      draw(tick + after);
      const pull = part('reset slider').getGlobalPosition();
      for (const [i, tie] of stitches().entries()) {
        const guest = stage.view.getChildrenByLabel('launched guest', true)[
          i + 1
        ];
        if (!guest) assert.fail('Missing reset passenger');
        const point = guest.getGlobalPosition();
        const root = tie.getGlobalPosition();
        const hook = tie.toGlobal({ x: 100, y: 0 });
        assert.ok(Math.hypot(pull.x - root.x, pull.y - root.y) < 0.01);
        assert.ok(Math.hypot(point.x - hook.x, point.y - hook.y) < 0.01);
      }
    }
    draw(tick + 60);
    assert.equal(stitches().length, 0);
  }
});

void test('the last zipper winds sixteen real threads through one tab and reuses its brass teeth on the next opening', async (t) => {
  const { stage, draw, face } = await lastDay(t);
  const tick = commandShow('LRXRR.RX').ticks - 1;
  const stitches = () =>
    stage.view.getChildrenByLabel('live stitch', true).filter((p) => p.visible);
  stage.start('LRXRR.RX', -1);
  for (let i = 0; i < 24; i++) {
    assert.equal(stage.hit(52 + i * 28, 376 - i, 87, face, 0), i < 16);
  }
  draw(tick + 8);
  assert.equal(stitches().length, 16);
  const teeth = stage.view.getChildrenByLabel('zip tooth', true);
  assert.equal(teeth.length, 36);
  assert.equal(
    new Set(teeth.map((p) => ('context' in p ? p.context : p))).size,
    1,
  );
  stage.start('LRXRR.RX', 1, true);
  draw(tick - 1);
  assert.equal(stitches().length, 0);
  draw(tick);
  assert.equal(stitches().length, 12);
  draw(tick + 68);
  assert.equal(stitches().length, 0);
});
