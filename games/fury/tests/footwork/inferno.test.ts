import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { InfernoShow } from '../../src/view/footwork/inferno/show';
import { costumePath } from '../../src/view/players/program';
import { assertImpactSeats, impactStage, strikeMoment } from './impact';

const MENU = ['LRXLL.LL', 'LRXLL.RR', 'LRXLL.LLR', 'LRXLL.LRL'] as const;

function kitchen(t: TestContext) {
  return impactStage(t, InfernoShow, [
    '/arcade/cast/stunt-dinner.webp',
    ...(['bunker', 'napalm', 'rotisserie'] as const).map(costumePath),
  ]);
}

void test('each dinner strike carries its live portrait from the projected impact on either opening', async (t) => {
  assert.equal(assertImpactSeats(await kitchen(t), MENU), 26);
});

void test('two eggs open on the painted split and both tines reach breakfast together', async (t) => {
  const { show, draw, find, bodies } = await kitchen(t);
  show.start('LRXLL.LL', -1, true);
  draw(0.16);
  const cup = find('west shell');
  const lid = find('west horns');
  assert.equal(cup.y, lid.y);
  draw(strikeMoment('LRXLL.LL', 0));
  assert.ok(lid.y < cup.y - 80);
  assert.equal(bodies().length, 5);
  for (const [name, sign] of [
    ['west fork', -1],
    ['east fork', 1],
  ] as const) {
    const tip = find(name).toGlobal({ x: 266, y: -31 });
    assert.ok(
      Math.hypot(tip.x - 160 - sign * 0.116 * 320, tip.y - 0.726 * 341) < 1.5,
      name,
    );
  }
  draw(strikeMoment('LRXLL.LL', 1));
  assert.ok(find('west fork').toGlobal({ x: 266, y: -31 }).x < 113);
  draw(strikeMoment('LRXLL.LL', 2));
  assert.ok(find('west fork').toGlobal({ x: 266, y: -31 }).x < 85);
});

void test('the hot seat crosses lanes, then ejects its turkey rump first while the cushion stays below', async (t) => {
  const { show, draw, find } = await kitchen(t);
  show.start('LRXLL.RR', -1, true);
  draw(strikeMoment('LRXLL.RR', 0));
  const seat = find('flying chair');
  const bird = find('ejected turkey');
  assert.ok(seat.x < 0);
  draw(strikeMoment('LRXLL.RR', 1));
  assert.ok(seat.x > 0);
  const last = strikeMoment('LRXLL.RR', 2);
  draw(last);
  const sitting = bird.y;
  draw(last + 0.2);
  assert.ok(bird.y < sitting - 85);
  assert.ok(bird.y < seat.y - 100);
  assert.ok(Math.abs(bird.rotation) > 1.5);
});

void test('a cook turns the crank by its moving knob until the roast wakes up and turns the cook', async (t) => {
  const { show, draw, find } = await kitchen(t);
  show.start('LRXLL.LLR', 1, true);
  for (const age of [0.27, 0.49, 0.72]) {
    draw(age);
    const grip = find('pig chef').toGlobal({ x: 0, y: 0 });
    const knob = find('spit crank').toGlobal({ x: -82, y: -92 });
    assert.ok(Math.hypot(grip.x - knob.x, grip.y - knob.y) < 0.001);
  }
  assert.equal(find('roast eyes').visible, false);
  draw(strikeMoment('LRXLL.LLR', 2));
  assert.equal(find('roast eyes').visible, true);
  const chef = find('pig chef');
  const before = chef.rotation;
  draw(strikeMoment('LRXLL.LLR', 3));
  assert.ok(Math.abs(chef.rotation - before) > Math.PI);
});

void test('the buffet crosses left, right, left, eats the cake on its last snap and coughs it up again', async (t) => {
  const { show, draw, find } = await kitchen(t);
  show.start('LRXLL.LRL', -1, true);
  for (const [index, side] of [-1, 1, -1].entries()) {
    const time = strikeMoment('LRXLL.LRL', index);
    draw(time - 0.13);
    const top = find('hungry lid');
    const tray = find('hungry tray');
    const spread = tray.y - top.y;
    draw(time + 0.135);
    assert.equal(Math.sign(top.x), side);
    assert.ok(tray.y - top.y < spread - 48);
  }
  const bite = strikeMoment('LRXLL.LRL', 2);
  draw(bite + 0.22);
  const cake = find('dessert');
  assert.equal(cake.visible, false);
  draw(bite + 0.53);
  assert.equal(cake.visible, true);
  assert.ok(cake.y < find('hungry lid').y);
});

void test('a barbecue interrupts dinner, accepts only its own strike and leaves no portraits on the reused stage', async (t) => {
  const { show, draw, bodies, art } = await kitchen(t);
  show.start('LRXLL.LL', -1, true);
  draw(0.3);
  assert.equal(bodies().length, 5);
  show.start('LRXLL.RX', 1);
  const ignition = strikeMoment('LRXLL.RX', 0);
  show.hit(57, 199, 71, undefined, 1);
  show.hit(211, 241, 63, art.actor('sheep'), 0);
  draw(ignition);
  assert.equal(bodies().length, 0);
  const coal = bodies('scorched guest');
  assert.equal(coal.length, 1);
  assert.equal(coal[0]?.x, 211);
  show.stop();
  assert.equal(draw(ignition + 0.32), false);
  assert.equal(bodies('scorched guest').length, 0);
  show.start('LRXLL.RX', -1, true);
  draw(0.5);
  assert.equal(bodies('scorched guest').length, 8);
  show.start('LRXLL.LLR', -1, true);
  draw(0.2);
  assert.equal(bodies('scorched guest').length, 0);
  assert.equal(bodies().length, 6);
  show.start('LRXLL.LRL', -1);
  draw(0.7);
  assert.equal(bodies().length, 0);
  assert.equal(draw(3), false);
  show.dispose();
  assert.equal(art.stuntProp('LRXLL', 8).destroyed, false);
});

void test('the escaping cake clears the lid and the turkey recoils at its own neck before launch', async (t) => {
  const { show, draw, find } = await kitchen(t);
  show.start('LRXLL.LRL', -1, true);
  draw(strikeMoment('LRXLL.LRL', 0));
  const cake = find('dessert');
  const lid = find('hungry lid');
  assert.equal(cake.parent === lid.parent, true);
  const stack = lid.parent;
  if (!stack) throw new Error('The lid needs its own stage');
  assert.ok(stack.children.indexOf(cake) > stack.children.indexOf(lid));
  show.start('LRXLL.RR', 1, true);
  draw(strikeMoment('LRXLL.RR', 1));
  const neck = find('gobbling neck');
  const before = neck.rotation;
  draw(strikeMoment('LRXLL.RR', 1) + 0.113);
  assert.ok(Math.abs(neck.rotation - before) > 0.16);
});

void test('both telescoping nozzles stay on their chilli stems through the bank and retract after ejection', async (t) => {
  const { show, draw, find } = await kitchen(t);
  show.start('LRXLL.RR', 1, true);
  for (const at of [strikeMoment('LRXLL.RR', 1), 1.21, 1.49]) {
    draw(at);
    for (const side of ['port', 'starboard']) {
      const valve = find(side + ' valve');
      const stem = find(side + ' chilli').toGlobal({ x: 22, y: -38 });
      const end = valve.toGlobal({ x: 96, y: 0 });
      assert.ok(Math.hypot(stem.x - end.x, stem.y - end.y) < 0.001);
    }
  }
  draw(strikeMoment('LRXLL.RR', 2) + 0.29);
  assert.equal(find('starboard valve').visible, false);
});
