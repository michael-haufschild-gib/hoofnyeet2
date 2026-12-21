import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import type { FootCode } from '../../src/sim/types/footwork';
import { commandShow } from '../../src/sim/types/command';
import { theatreCourt } from './docket';

async function hearing(t: TestContext) {
  const { art, show, part: prop } = await theatreCourt(t);
  const grid = { ground: 405, zoom: 0.8 };
  const draw = (tick: number) => show.draw(tick * STEP, 600, 475, grid);
  const sheep = art.actor('sheep');
  return { show, prop, draw, sheep, grid };
}

const trials: FootCode[] = [
  'LLRR.LL',
  'LLRR.RR',
  'LLRR.LLR',
  'LLRR.LRL',
  'LLRR.RX',
];

void test('the travelling court throws no blood or body parts into a missed lane or off a surviving boss', async (t) => {
  const { show, prop, draw } = await hearing(t);
  for (const code of trials)
    for (const survivor of [true, false]) {
      show.start(code, -1);
      for (const [i, strike] of commandShow(code).strikes.entries()) {
        if (survivor) show.hit(149, 322, 159, undefined, i);
        draw(strike.tick + 2);
        assert.equal(prop('red wake').visible, false, code);
      }
      const finish = commandShow(code).ticks;
      draw(finish + 66);
      assert.equal(prop('kidney 1').visible, false, code);
      assert.equal(prop('red wake').visible, false, code);
    }
});

void test('the tread drives a tall airborne attacker onto the safe-area floor and leaves the split at that spot on both leads', async (t) => {
  const { show, prop, draw, sheep, grid } = await hearing(t);
  for (const sign of [-1, 1] as const) {
    show.start('LLRR.LLR', sign);
    const x = 300 + sign * 217;
    const y = grid.ground - 138;
    draw(178);
    show.hit(x, y, 138, sheep, 0);
    draw(179);
    const boot = prop('justice boot');
    const sole = () => boot.toGlobal({ x: 0, y: 114 });
    assert.ok(Math.abs(sole().x - x) < 35);
    assert.ok(Math.abs(sole().y - y) < 38);
    draw(185);
    assert.ok(Math.abs(sole().y - grid.ground) < 1);
    const split = prop('floor cracks').getGlobalPosition();
    assert.ok(Math.abs(split.y - grid.ground) < 0.01);
    assert.ok(Math.abs(split.x - x) < 35);
    const body = prop('defendant 1');
    assert.ok(body.height < 18);
    assert.ok(Math.abs(body.getGlobalPosition().y - grid.ground) < 16);
    draw(232);
    assert.deepEqual(prop('floor cracks').getGlobalPosition(), split);
    assert.equal(prop('kidney 2').visible, true);
  }
});

void test('both leads drive the hoof nail into the recorded spot before lifting the parchment and its witnesses', async (t) => {
  const { show, prop, draw, sheep } = await hearing(t);
  for (const side of [-1, 1] as const) {
    show.start('LLRR.LL', side);
    const x = 300 + side * 129;
    show.hit(x, 373, 64, sheep, 0);
    draw(46);
    const paper = prop('summons').getGlobalPosition();
    assert.ok(Math.hypot(paper.x - x, paper.y - 373) < 14);
    const far = 300 + side * 238;
    show.hit(far, 294, 113, sheep, 1);
    draw(167);
    const nail = prop('hoof tack');
    const tip = () => nail.toGlobal({ x: 18, y: 137 });
    assert.ok(Math.hypot(tip().x - far, tip().y - 294) < 3);
    draw(175);
    assert.ok(tip().y > 380 && tip().y < 411);
    draw(252);
    assert.ok(tip().y < 280);
    const face = prop('defendant 2').getGlobalPosition();
    assert.ok(Math.hypot(face.x - tip().x, face.y - tip().y) < 58);
  }
});

void test('the law book and elastic knot visit each new witness on the precise attack tick', async (t) => {
  const { show, prop, draw, sheep, grid } = await hearing(t);
  for (const side of [-1, 1] as const)
    for (const code of ['LLRR.RR', 'LLRR.LRL'] as const) {
      show.start(code, side);
      const bench = code === 'LLRR.RR';
      for (const [i, beat] of commandShow(code).strikes.entries()) {
        const x = 300 - side * beat.side * (231 - i * 67);
        const y = grid.ground - 32 - i * 38;
        show.hit(x, y, 57 + 31 * i, sheep, i);
        draw(beat.tick);
        const on = prop(bench ? 'law book' : 'jury knot').getGlobalPosition();
        assert.ok(Math.hypot(x - on.x, y - on.y) < 36, code + ' ' + i);
        if (bench && i === 2) {
          const desk = prop('entire bench').toGlobal({ x: 0, y: 107 });
          assert.ok(Math.hypot(x - desk.x, y - desk.y) < 20);
        }
      }
    }
});

void test('Plea Baguette reels in a split verdict from opposite wings while keeping both loaves beside Buttercup', async (t) => {
  const { show, prop, draw, sheep } = await hearing(t);
  for (const side of [-1, 1] as const) {
    show.start('LLRR.RX', side);
    show.hit(300 - side * 97, 351, 89, sheep, 0);
    show.hit(300 - side * 192, 354, 56, sheep, 0);
    draw(48);
    show.hit(300 + side * 219, 302, 105, sheep, 1);
    show.hit(300 - side * 211, 352, 88, sheep, 1);
    for (const tick of [193, 196, 200, 204]) {
      draw(tick);
      for (const i of [3, 4]) {
        const tip = prop('melted cheese ' + i).toGlobal({ x: 100, y: 0 });
        const face = prop('defendant ' + i).getGlobalPosition();
        assert.ok(Math.hypot(tip.x - face.x, tip.y - face.y) < 2);
      }
    }
    for (let tick = 48; tick < 268; tick++) {
      draw(tick);
      for (const label of ['lower loaf', 'upper loaf', 'false teeth']) {
        const sandwich = prop(label);
        if (!sandwich.visible) continue;
        assert.ok(
          (sandwich.getGlobalPosition().x - 300) * -side >= 131,
          label + ' at ' + tick,
        );
      }
    }
    draw(222);
    assert.equal(prop('melted cheese 3').visible, false);
    assert.ok(prop('defendant 3').height < 32);
  }
});
