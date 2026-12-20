import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { PipesShow } from '../../src/view/footwork/pipes/show';
import { assertImpactSeats, impactStage, strikeMoment } from './impact';

const MENU = [
  'LRLLX.LL',
  'LRLLX.RR',
  'LRLLX.LLR',
  'LRLLX.LRL',
  'LRLLX.RX',
] as const;

function washroom(t: TestContext) {
  return impactStage(t, PipesShow, [
    '/arcade/cast/stunt-pipes.webp',
    '/arcade/cast/bunker.webp',
  ]);
}

void test('each porcelain strike carries its live portrait from the projected impact on either opening', async (t) => {
  assert.equal(assertImpactSeats(await washroom(t), MENU), 28);
});

function centre(values: Float32Array, index: number) {
  const i = index < 0 ? values.length - 4 : index * 4;
  return {
    x: ((values[i] ?? 0) + (values[i + 2] ?? 0)) / 2,
    y: ((values[i + 1] ?? 0) + (values[i + 3] ?? 0)) / 2,
  };
}

void test('the plunger stretches its wool from the sheep to the rubber lip and turns it inside out on the yank', async (t) => {
  const { show, draw, find, surface } = await washroom(t);
  const code = 'LRLLX.LL';
  show.start(code, -1, true);
  const yank = strikeMoment(code, 1);
  const start = strikeMoment(code, 0);
  draw(start + 0.09);
  const rubber = find('rubber lip');
  const short = surface('wool strand');
  const length = () => {
    const a = centre(short.positions, 0);
    const b = centre(short.positions, -1);
    return Math.hypot(b.x - a.x, b.y - a.y);
  };
  const initial = length();
  draw(yank - STEP);
  const tip = centre(short.positions, -1);
  assert.ok(length() > initial + 74);
  assert.ok(Math.hypot(rubber.x - tip.x, rubber.y - tip.y) < 0.001);
  assert.equal(find('inverted sheep').visible, false);
  draw(yank + 0.16);
  assert.equal(find('inverted sheep').visible, true);
  assert.equal(find('woolly volunteer').visible, false);
});

void test('three lid bites swing on the brass hinge and close over the same lower tooth row', async (t) => {
  const { show, draw, find } = await washroom(t);
  const code = 'LRLLX.RR';
  show.start(code, 1, true);
  for (const index of [0, 1, 2]) {
    const at = strikeMoment(code, index);
    draw(at - 0.169);
    const lid = find('crocodile lid');
    const lower = find('lower teeth');
    const open = lid.rotation - lower.rotation;
    draw(at);
    assert.ok(lid.rotation - lower.rotation > open + 0.4);
    const hinge = lower.toGlobal({ x: -78, y: 18 });
    const pin = lid.toGlobal({ x: 0, y: 0 });
    assert.ok(Math.hypot(pin.x - hinge.x, pin.y - hinge.y) < 0.001);
  }
});

void test('a continuous bidet jet starts at the nozzle, strikes the booked lane and strips one skeleton from each arrival', async (t) => {
  const { show, draw, find, bodies, surface } = await washroom(t);
  const code = 'LRLLX.LLR';
  show.start(code, -1, true);
  for (const [i, blow] of commandShow(code).strikes.entries()) {
    const at = strikeMoment(code, i);
    draw(at);
    const nozzle = find('pink bidet');
    const jet = surface('water pressure');
    const root = centre(jet.positions, 0);
    assert.ok(Math.hypot(root.x - nozzle.x, root.y - nozzle.y) < 0.001);
    assert.equal(Math.sign(centre(jet.positions, -1).x), blow.side);
    draw(at + 0.165);
    assert.equal(bodies('rinsed guest').length, blow.count);
    const current = jet.positions.slice();
    draw(at + 0.165);
    assert.deepEqual(jet.positions, current);
  }
  show.start(code, 1);
  draw(strikeMoment(code, 0) + 0.165);
  assert.equal(bodies('rinsed guest').length, 0);
});

void test('the pigeon lifts the throne on two attached straps and lets it fall free before the third impact', async (t) => {
  const { show, draw, find, surface } = await washroom(t);
  const code = 'LRLLX.LRL';
  show.start(code, -1, true);
  draw(strikeMoment(code, 1));
  const seat = find('porcelain throne');
  const bird = find('delivery pigeon');
  const low = seat.y;
  const inspect = () => {
    const feet = bird.toGlobal({ x: 0, y: 88 });
    for (const [label, x, y] of [
      ['front sling', -84, 10],
      ['back sling', 95, -71],
    ] as const) {
      const strap = find(label);
      const hook = strap.toGlobal({ x: 0, y: 100 });
      const grip = strap.toGlobal({ x: 0, y: 0 });
      const lip = seat.toGlobal({ x, y });
      assert.ok(Math.hypot(hook.x - lip.x, hook.y - lip.y) < 0.001);
      assert.ok(Math.hypot(grip.x - feet.x, grip.y - feet.y) < 0.001);
    }
  };
  inspect();
  const wing = surface('delivery pigeon').positions.slice();
  const land = strikeMoment(code, 2);
  draw(land - 0.396);
  inspect();
  const high = seat.y;
  assert.ok(high < low - 95);
  assert.notDeepEqual(surface('delivery pigeon').positions, wing);
  draw(land - 0.096);
  assert.ok(seat.y > high + 37);
  assert.equal(find('front sling').visible, false);
  draw(land);
  assert.ok(seat.y > high + 142);
  assert.ok(bird.y < seat.y - 150);
});

void test('a tank fires two rolls and one giant round from its actual muzzle before splitting the last strike across both lanes', async (t) => {
  const { show, draw, find, surface } = await washroom(t);
  const code = 'LRLLX.RX';
  show.start(code, 1, true);
  for (const [i, name] of [
    'first roll',
    'second roll',
    'three ton round',
  ].entries()) {
    const blast = strikeMoment(code, i);
    draw(blast - (i === 2 ? 0.431 : 0.219));
    const muzzle = find('cistern cannon').toGlobal({ x: 177, y: -43 });
    const shot = find(name);
    const shell = shot.toGlobal({ x: 0, y: 0 });
    assert.ok(Math.hypot(shell.x - muzzle.x, shell.y - muzzle.y) < 0.001);
    draw(blast);
    assert.equal(Math.sign(shot.x), i === 2 ? 0 : i === 0 ? 1 : -1);
  }
  const left = surface('left blowback');
  const right = surface('right blowback');
  assert.ok(centre(left.positions, -1).x < -100);
  assert.ok(centre(right.positions, -1).x > 100);
});

void test('stopping a porcelain act clears its portraits, reuses the water rig and frees each dynamic buffer once on disposal', async (t) => {
  const { show, draw, bodies, surface, art } = await washroom(t);
  show.start('LRLLX.LLR', -1, true);
  draw(0.44);
  const stream = surface('water pressure');
  const buffer = stream.getBuffer('aPosition');
  show.stop();
  assert.equal(draw(0.46), false);
  assert.equal(bodies().length, 0);
  show.start('LRLLX.LLR', 1, true);
  draw(0.48);
  assert.equal(surface('water pressure'), stream);
  show.dispose();
  assert.equal(buffer.destroyed, true);
  assert.equal(art.stuntProp('LRLLX', 4).destroyed, false);
});

void test('the last three skeletons fan into separate silhouettes while the bidet is still spraying', async (t) => {
  const { show, draw, bodies } = await washroom(t);
  const code = 'LRLLX.LLR';
  show.start(code, -1, true);
  draw(strikeMoment(code, 2) + 0.179);
  const skeletons = bodies('rinsed guest');
  assert.equal(skeletons.length, 3);
  for (const a of skeletons)
    for (const b of skeletons) {
      if (a === b) continue;
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 92);
    }
});

void test('the rubber cup withdraws from the rump side of the sheep and leaves its expression unobscured', async (t) => {
  const { show, draw, find } = await washroom(t);
  show.start('LRLLX.LL', -1, true);
  draw(strikeMoment('LRLLX.LL', 0) + 0.29);
  const sheep = find('woolly volunteer');
  assert.ok(sheep.scale.x < 0);
  assert.ok(find('rubber lip').x > sheep.x + 15);
});

void test('the septic grin opens at the middle while the outside lip stays pinned to its silhouette', async (t) => {
  const { show, draw, find, surface } = await washroom(t);
  const code = 'LRLLX.RX';
  show.start(code, -1, true);
  const last = strikeMoment(code, 2);
  draw(last - 0.135);
  const jaw = find('septic grin');
  const p = surface('septic grin').positions;
  const middle = p[17] ?? 0;
  const lipX = jaw.x;
  const lipY = jaw.y;
  const tilt = jaw.rotation;
  const outline = p[5];
  draw(last + 0.027);
  assert.ok((p[17] ?? 0) > middle + 7);
  assert.deepEqual(
    [jaw.x, jaw.y, jaw.rotation, p[5]],
    [lipX, lipY, tilt, outline],
  );
});

void test('the bidet strips one fallen escort and leaves both surviving bosses in the fight', async (t) => {
  const { show, draw, bodies, art } = await washroom(t);
  const code = 'LRLLX.LLR';
  show.start(code, 1);
  show.hit(216, 217, 93, undefined, 0);
  draw(strikeMoment(code, 0) + 0.164);
  assert.equal(bodies('rinsed guest').length, 0);
  show.hit(79, 198, 127, undefined, 1);
  draw(strikeMoment(code, 1) + 0.164);
  assert.equal(bodies('rinsed guest').length, 0);
  show.hit(101, 237, 54, art.actor('sheep'), 2);
  draw(strikeMoment(code, 2) + 0.164);
  assert.equal(bodies('rinsed guest').length, 1);
});
