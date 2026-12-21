import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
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
  for (const [name, index, sign] of [
    ['west fork', 0, -1],
    ['east fork', 1, 1],
  ] as const) {
    const tip = find(name).toGlobal({ x: 266, y: -31 });
    const sheep = bodies()[index]?.getGlobalPosition();
    if (!sheep) assert.fail('No breakfast on the fork');
    assert.ok(Math.abs(sheep.x - 160 - sign * 0.116 * 320) < 0.001);
    assert.ok(Math.abs(sheep.y - (0.83 * 341 - 35.7 * (320 / 540))) < 0.001);
    assert.ok(Math.hypot(tip.x - sheep.x, tip.y - sheep.y) < 0.001, name);
  }
  draw(strikeMoment('LRXLL.LL', 1));
  assert.ok(find('west fork').toGlobal({ x: 266, y: -31 }).x < 113);
  draw(strikeMoment('LRXLL.LL', 2));
  const west = find('west fork').toGlobal({ x: 266, y: -31 });
  const east = find('east fork').toGlobal({ x: 266, y: -31 });
  assert.ok(Math.abs(west.x - 85.12) < 0.001);
  assert.ok(Math.abs(east.x - 66.24) < 0.001);
});

const contacts = [
  ['LRXLL.LL', ['west fork'], 266, -31],
  [
    'LRXLL.RR',
    ['port chilli', 'starboard chilli', 'starboard chilli'],
    -70,
    212,
  ],
  ['LRXLL.LLR', ['spit point'], 140, 0],
  ['LRXLL.LRL', ['snatching tongue'], 132, 0],
] as const;

for (const [code, names, px, py] of contacts) {
  void test(`${code} lines up its working tip with each moving lead and takes the recorded contact through a turn`, async (t) => {
    const { show, find, art } = await kitchen(t);
    const point = { x: px, y: py };
    for (const side of [-1, 1] as const) {
      show.start(code, side);
      for (const [i, strike] of commandShow(code).strikes.entries()) {
        const x = -side * (strike.side || -1) * (128 + 29 * i);
        const y = -58 - i * 13;
        const lead = { strike: i, x: x * 0.93, y: y - 14, h: 91 };
        const grid = { ground: 438, zoom: 0.55 };
        show.draw((strike.tick - 1) * STEP, 320, 552, { ...grid, lead });
        const tool = find(names[i] ?? names[0]);
        assert.equal(tool.visible, true);
        const tip = tool.toGlobal(point);
        const miss = Math.hypot(
          tip.x - 160 - lead.x * 0.55,
          tip.y - 438 - lead.y * 0.55,
        );
        assert.ok(miss < 6, tool.label + ' trailed lead by ' + miss);
        const tx = 160 + x * 0.55;
        const ty = 438 + y * 0.55;
        show.hit(tx, ty, 51, art.actor('sheep'), i);
        show.draw(strike.tick * STEP, 320, 552, grid);
        const hit = tool.toGlobal(point);
        assert.ok(Math.hypot(hit.x - tx, hit.y - ty) < 0.001, tool.label);
        show.draw((strike.tick + 0.9) * STEP, 568, 232, {
          ground: 173,
          zoom: 0.47,
        });
        const turn = tool.toGlobal(point);
        assert.ok(
          Math.hypot(turn.x - 284 - x * 0.47, turn.y - 173 - y * 0.47) < 1,
          tool.label,
        );
      }
    }
  });

  void test(`${code} strikes the floor on a miss and sheds no parts from an empty lane or a survivor`, async (t) => {
    const { show, find, bodies } = await kitchen(t);
    const grid = { ground: 319, zoom: 0.8 };
    for (const struck of [false, true]) {
      show.start(code, 1);
      for (const [i, strike] of commandShow(code).strikes.entries()) {
        if (struck)
          show.hit(285 - (strike.side || -1) * 124, 249, 85, undefined, i);
        show.draw(strike.tick * STEP, 570, 411, grid);
        const tool = find(names[i] ?? names[0]);
        const tip = tool.toGlobal({ x: px, y: py });
        assert.ok(
          Math.abs(tip.y - (struck ? 249 : grid.ground)) < 0.001,
          tool.label,
        );
        assert.equal(bodies().length, Number(struck));
        for (const dt of [5, 15, 38, 49]) {
          show.draw((strike.tick + dt) * STEP, 570, 411, grid);
          for (const label of ['spark', 'eye', 'bone', 'tooth', 'heart']) {
            assert.equal(bodies(label).length, 0, label + ' at +' + dt);
          }
        }
      }
    }
  });
}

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

void test('the final triple launch sends the two chillies and central exhaust into three separate opponents', async (t) => {
  const { show, find, art, bodies } = await kitchen(t);
  const last = strikeMoment('LRXLL.RR', 2);
  const names = ['starboard chilli', 'port chilli', 'tailpipe flame'];
  const grid = { ground: 363, zoom: 0.87 };
  for (const side of [-1, 1] as const) {
    show.start('LRXLL.RR', side);
    for (let i = 0; i < 3; i++)
      show.hit(
        360 - side * (83 + 78 * i),
        314 - 17 * i,
        89,
        art.actor('sheep'),
        2,
      );
    show.draw(last, 720, 454, grid);
    assert.equal(bodies().length, 3);
    for (const [i, name] of names.entries()) {
      const joint = find(name);
      const tip = joint.toGlobal(
        i < 2 ? { x: -70, y: 212 } : { x: 0, y: -133 },
      );
      const guest = bodies()[i]?.getGlobalPosition();
      if (!guest) assert.fail('Missing hot seat guest');
      assert.equal(joint.visible, true);
      assert.ok(Math.hypot(tip.x - guest.x, tip.y - guest.y) < 0.001, name);
    }
  }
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

void test('the barbecue feet stay planted while both ends of the spit hook their victims and haul them onto the axle', async (t) => {
  const { show, find, bodies, art } = await kitchen(t);
  for (const i of [1, 3]) {
    const at = strikeMoment('LRXLL.LLR', i);
    const grid = { ground: 391, zoom: 0.77 };
    const sign = i === 1 ? -1 : 1;
    show.start('LRXLL.LLR', -1);
    show.hit(390 + sign * 128, 336, 76, art.actor('sheep'), i);
    show.hit(390 + sign * 196, 301, 86, art.actor('sheep'), i);
    for (const tick of [0, 11]) {
      show.draw(at + tick * STEP, 780, 492, grid);
      const spit = find('turning spit');
      for (const x of [-166, 166])
        assert.ok(
          Math.abs(spit.toGlobal({ x, y: 148 }).y - grid.ground) < 0.001,
        );
      for (const [rank, name] of ['spit point', 'spit prong'].entries()) {
        const guest = bodies()[rank]?.getGlobalPosition();
        if (!guest) assert.fail('Empty spit');
        const tip = find(name).toGlobal({ x: 140, y: 0 });
        assert.ok(Math.hypot(tip.x - guest.x, tip.y - guest.y) < 0.001, name);
        if (tick) assert.ok(guest.y < (rank ? 301 : 336) - 20);
      }
    }
  }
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
