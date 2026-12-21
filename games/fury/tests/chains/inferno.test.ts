import assert from 'node:assert/strict';
import test from 'node:test';
import { placeEnemy } from '../../src/sim/combat/paths';
import { performCommand } from '../../src/sim/combat/perform';
import { fireSpecial } from '../../src/sim/combat/special';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { InfernoShow } from '../../src/view/footwork/inferno/show';
import { FOOTWORK_PICTURES } from '../../src/view/footwork/pictures';
import { marchingSheep } from '../combat/entrants';
import { impactStage, strikeMoment } from '../footwork/impact';
import { knockoutScreen } from '../interval/knockout';
import { liveCommand } from '../moves/fixture';

const tips = [
  ['LRXLL.LL', 'west fork', 266, -31],
  ['LRXLL.RR', 'port chilli', -70, 212],
  ['LRXLL.LLR', 'spit point', 140, 0],
  ['LRXLL.LRL', 'snatching tongue', 132, 0],
] as const;

const service = {
  'LRXLL.LL': ['west fork', 'east fork'],
  'LRXLL.RR': ['starboard chilli', 'port chilli', 'tailpipe flame'],
  'LRXLL.LLR': ['spit point', 'spit prong'],
  'LRXLL.LRL': ['snatching tongue', 'second helping', 'last morsel'],
};

void test('Practice dishes up all 22 sheep on the correct working tips in either direction above the actual key rail', async (t) => {
  const { show, find } = await impactStage(t, InfernoShow, FOOTWORK_PICTURES);
  let delivered = 0;
  for (const [code, first, px, py] of tips) {
    for (const side of [-1, 1] as const) {
      show.start(code, side, true);
      const guests = show.view.getChildrenByLabel('launched guest', true);
      let position = 0;
      for (const [i, hit] of commandShow(code).strikes.entries()) {
        if (hit.count === 'all') assert.fail('Unexpected wipe');
        for (const [w, h] of [
          [320, 374],
          [568, 169],
        ] as const) {
          show.draw(hit.tick * STEP, w, h);
          for (let rank = 0; rank < hit.count; rank++) {
            const name = i === 0 && rank === 0 ? first : service[code][rank];
            if (!name) assert.fail('Missing tool');
            const tool = find(name);
            const guest = guests[position + rank];
            if (!guest?.visible) assert.fail('Missing diner');
            const body = guest.getGlobalPosition();
            const point = tool.toGlobal(
              rank === 2 && code === 'LRXLL.RR'
                ? { x: 0, y: -133 }
                : { x: px, y: py },
            );
            assert.equal(tool.visible, true);
            assert.ok(
              Math.hypot(point.x - body.x, point.y - body.y) < 0.001,
              name,
            );
            assert.ok(body.y < h * (w > h ? 0.76 : 0.83));
            delivered++;
          }
        }
        position += hit.count;
      }
    }
  }
  assert.equal(delivered, 88);
});

void test('the roast takes the wheel without one frame of daylight between the knob and either working hand', async (t) => {
  const { show, find } = await impactStage(t, InfernoShow, FOOTWORK_PICTURES);
  const at = strikeMoment('LRXLL.LLR', 1);
  for (const side of [-1, 1] as const) {
    show.start('LRXLL.LLR', side, true);
    for (let i = 0; i <= 110; i++) {
      show.draw(at + i * STEP, 568, 320);
      const pin = find('spit crank').toGlobal({ x: -82, y: -92 });
      const palm = find('pig chef').getGlobalPosition();
      const wing = find('crank wing').toGlobal({ x: 114, y: -108 });
      const gap = Math.min(
        Math.hypot(palm.x - pin.x, palm.y - pin.y),
        Math.hypot(wing.x - pin.x, wing.y - pin.y),
      );
      assert.ok(gap < 0.001, 'unclaimed wheel for +' + i + ' by ' + gap);
    }
  }
});

void test('the live kitchen catches a moving sheep at its painted height under the kicking pony through mirroring and gravity', async (t) => {
  const { s, cast, step, part, stage, show } = await liveCommand(t, null);
  s.stop = 199;
  let takes = 0;
  for (const [code, name, x, y] of tips) {
    for (const side of [-1, 1] as const) {
      show.stop();
      cast.clear();
      stage.resize(
        side < 0 ? knockoutScreen(320, 568) : knockoutScreen(568, 320),
      );
      stage.layout.roof = side < 0 ? 0 : 66;
      stage.frame(0, 0);
      const hit = commandShow(code).strikes[0];
      if (!hit) assert.fail('No opening strike');
      const tick = s.step + hit.tick;
      const sheep = marchingSheep(s, tick * STEP + 0.24, side);
      sheep.size = 1.28;
      s.tally.hits += 50;
      delete s.meter.special;
      const mark = { code, side };
      fireSpecial(s, s.tally.hits, mark);
      const move = s.meter.special;
      if (!move) assert.fail('Missing opening');
      step(s.step, ...s.events.splice(0));
      s.step = tick - 1;
      s.time = s.step * STEP;
      placeEnemy(sheep, s.time);
      cast.update(s, s.time, 0, stage.layout.span);
      const body = cast.where(sheep.uid);
      if (!body) assert.fail('Sheep never reached the lane');
      step(s.step);
      const tool = part(name);
      const start = stage.world.toGlobal(body);
      const lead = tool.toGlobal({ x, y });
      assert.ok(Math.hypot(lead.x - start.x, lead.y - start.y) < 0.1, name);
      s.step = tick;
      s.time = tick * STEP;
      performCommand(s, move, mark);
      step(tick, ...s.events.splice(0));
      show.pose(s, s.time, 3);
      assert.ok(part('Power moves').zIndex < 3);
      assert.deepEqual([...cast.blows.carried], [sheep.uid]);
      const guest = part('launched guest');
      const portrait = guest.getGlobalPosition();
      const tip = tool.toGlobal({ x, y });
      assert.ok(Math.hypot(tip.x - start.x, tip.y - start.y) < 0.001, name);
      assert.ok(Math.hypot(portrait.x - start.x, portrait.y - start.y) < 0.001);
      assert.ok(
        Math.abs(guest.getBounds().height - body.h * stage.layout.zoom) < 0.01,
      );
      assert.equal(guest.getGlobalTransform().d < 0, side > 0);
      takes++;
    }
  }
  assert.equal(takes, 8);
});

const heads = [
  ['LRXLL.LL', 'west horns', 76, -123, 0.12],
  ['LRXLL.RR', 'ejected turkey', -88, -89, 0.26],
  ['LRXLL.LLR', 'pig chef', 59, -92, 0.26],
  ['LRXLL.LRL', 'hungry lid', 0, -90, 0.26],
  ['LRXLL.LRL', 'dessert', 0, -36, 0.26],
] as const;

const queue = [
  ['LRXLL.LL', 2, -1, 'east fork', 266, -31],
  ['LRXLL.RR', 2, 1, 'port chilli', -70, 212],
  ['LRXLL.LLR', 1, -1, 'spit prong', 140, 0],
  ['LRXLL.LRL', 1, 1, 'second helping', 132, 0],
] as const;

for (const [code, strike, lane, name, x, y] of queue) {
  void test(`the ${name} follows the lead into a double hit without jumping across the screen on contact`, async (t) => {
    const { show, find, art } = await impactStage(
      t,
      InfernoShow,
      FOOTWORK_PICTURES,
    );
    const at = strikeMoment(code, strike);
    const grid = { ground: 330, zoom: 0.55 };
    const lead = { strike, x: 139 * lane, y: -65, h: 101 };
    show.start(code, -1);
    show.draw(at - STEP, 320, 398, { ...grid, lead });
    const tip = find(name);
    assert.equal(tip.visible, true);
    const start = tip.toGlobal({ x, y });
    show.hit(160 + lane * 76, 294, 56, art.actor('sheep'), strike);
    show.hit(160 + lane * 105, 288, 64, art.actor('sheep'), strike);
    show.draw(at, 320, 398, grid);
    const end = tip.toGlobal({ x, y });
    const gap = Math.hypot(end.x - start.x, end.y - start.y);
    assert.ok(gap < 15, name + ' jumped by ' + gap);
    assert.ok(Math.hypot(end.x - 160 - lane * 105, end.y - 288) < 0.001);
  });

  void test(`the ${name} closes on the only recorded opponent if the second place stays empty`, async (t) => {
    const { show, find, bodies, art } = await impactStage(
      t,
      InfernoShow,
      FOOTWORK_PICTURES,
    );
    const at = strikeMoment(code, strike);
    const tx = 160 + lane * 76;
    show.start(code, -1);
    show.hit(tx, 294, 56, art.actor('sheep'), strike);
    show.draw(at, 320, 398, { ground: 330, zoom: 0.55 });
    const tip = find(name).toGlobal({ x, y });
    assert.ok(Math.hypot(tip.x - tx, tip.y - 294) < 0.001, name);
    assert.equal(bodies().length, 1);
  });
}

for (const [code, name, x, y, margin] of heads) {
  void test(`the kitchen keeps its ${name} in frame through the last tumble on both short screens`, async (t) => {
    const { show, find } = await impactStage(t, InfernoShow, FOOTWORK_PICTURES);
    const score = commandShow(code);
    for (const [width, height, ground] of [
      [320, 336, 279],
      [568, 320, 243],
    ] as const) {
      show.start(code, -1, true);
      const actor = find(name);
      const grid = { ground, zoom: width / 640 };
      for (let tick = 24; tick < score.ticks + 75; tick += 2) {
        show.draw(tick * STEP, width, height, grid);
        if (!actor.visible || actor.alpha < 0.2) continue;
        const point = actor.toGlobal({ x, y });
        assert.ok(
          point.y >= margin * ground,
          width + ' at ' + tick + ' reached ' + point.y,
        );
      }
    }
  });
}

void test('a planted buffet winds the entire three-person queue onto its tray before the teeth shut', async (t) => {
  const { show, find, bodies, art } = await impactStage(
    t,
    InfernoShow,
    FOOTWORK_PICTURES,
  );
  const at = strikeMoment('LRXLL.LRL', 1);
  const grid = { ground: 459, zoom: 0.67 };
  const tongues = ['snatching tongue', 'second helping', 'last morsel'];
  for (const side of [-1, 1] as const) {
    show.start('LRXLL.LRL', side);
    for (let i = 0; i < 3; i++)
      show.hit(
        225 - side * (76 + 56 * i),
        408 - i * 18,
        75,
        art.actor('sheep'),
        1,
      );
    for (const tick of [0, 8]) {
      show.draw(at + tick * STEP, 450, 570, grid);
      const plate = find('hungry tray');
      const base = plate.toGlobal({ x: -69, y: 125 });
      assert.ok(Math.abs(base.y - grid.ground) < 0.001);
      for (const [i, name] of tongues.entries()) {
        const point = find(name).toGlobal({ x: 132, y: 0 });
        const guest = bodies()[i]?.getGlobalPosition();
        if (!guest) assert.fail('Missing guest ' + i);
        assert.ok(Math.hypot(point.x - guest.x, point.y - guest.y) < 0.001);
        if (tick) assert.ok(guest.y < 408 - i * 18 - 9);
      }
    }
    show.draw(at + 0.21, 450, 570, grid);
    for (const body of bodies()) assert.equal(body.alpha, 0);
    for (const name of tongues) assert.equal(find(name).visible, false);
  }
});
