import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { GADGETS, PERK_IDS } from '../../src/sim/types/perk-ids';
import type { Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { Gizmos } from '../../src/view/gear/gizmos';
import type { Theatre } from '../../src/view/supers/weapon';
import { ponyRing } from '../rigs/pony-ring';

function wire(t: TestContext) {
  const actors = new Litter().view;
  const world = new Litter().view;
  const { pony, state, draw, step } = ponyRing(t);
  const sparks: number[][] = [];
  const on = {
    cues: { play() {} },
    roll: () => 0.5,
    gore: { spray: (x: number, y: number) => sparks.push([x, y]) },
    stage: { layout: { span: 290 } },
  } as unknown as Theatre;
  const effects = new Gizmos(on, pony.outfit);
  world.addChild(actors, effects.view);
  actors.addChild(pony.view);
  world.scale.set(0.83);
  world.rotation = 0.04;
  world.position.set(163, 298);
  actors.position.set(8, -10);
  actors.rotation = -0.03;
  t.after(() => {
    effects.clear();
    pony.view.removeFromParent();
    world.destroy({ children: true });
  });
  function zap(side: Side, x: number) {
    const event = { type: 'gadget', id: 'coil', side, x, delay: 0 } as const;
    pony.outfit.cue(state, event);
    effects.fire(event);
  }
  function render(dt: number) {
    draw();
    effects.update(state, dt);
    return effects.view.children.filter(
      (c) => c.label === 'plasma' && c.visible,
    );
  }
  return { render, zap, effects, sparks, state, step, pony, world };
}

// Plasma extends by one radius at both ends for its corona.
function terminal(ray: Gizmos['view'], end: Side) {
  const r = (ray.scale.x - ray.scale.y) * 0.5;
  const point = {
    x: ray.x + end * r * Math.cos(ray.rotation),
    y: ray.y + end * r * Math.sin(ray.rotation),
  };
  return ray.parent?.toGlobal(point);
}

void test('both Curly Coil arcs stay on the silver ball through recoil, rapid kicks, a flip and a camera change', (t) => {
  const { render, zap, pony, state, step, world } = wire(t);
  state.perks = [...PERK_IDS, ...GADGETS, ...GADGETS];
  render(0);
  const coil = pony.view.getChildByLabel('coil', true);
  const plate = coil?.getChildByLabel('plate');
  if (!plate) assert.fail('Missing Curly Coil');
  zap(-1, -270);
  zap(1, 342);
  const directions = new Set<number>();
  for (let i = 0; i < 24; i++) {
    if (i === 15) state.meter.detonationTick = state.step - 52;
    step(i % 6 < 3 ? 'R' : 'L');
    world.rotation += 0.002;
    const rays = render(STEP);
    directions.add(pony.view.scale.x);
    assert.equal(rays.length, 2);
    const globe = plate.toGlobal({
      // The ring uses Pixi's unit texture in place of the loaded 144px cell.
      x: 73.5 / 144 - 0.5,
      y: 19.5 / 144 - 0.84,
    });
    for (const beam of rays) {
      const pin = terminal(beam, -1);
      if (!pin) assert.fail('Detached beam');
      const miss = Math.hypot(pin.x - globe.x, pin.y - globe.y);
      assert.ok(
        miss < 0.01,
        'Missed terminal by ' + miss + ' px on frame ' + i,
      );
    }
  }
  assert.deepEqual(directions, new Set([-1, 1]));
  assert.equal(render(0.06).length, 0);
});

void test('on the bend of a narrow stage the two sparks and both far ends agree inside the frame', (t) => {
  const { render, zap, effects, state, sparks } = wire(t);
  state.perks = ['coil', 'coil', 'coil'];
  render(0);
  zap(1, 390);
  zap(-1, -390);
  const beams = render(0);
  assert.equal(beams.length, 2);
  for (const [i, ray] of beams.entries()) {
    const tip = terminal(ray, 1);
    if (!tip) assert.fail('Detached spark');
    const at = effects.view.toLocal(tip);
    assert.ok(at.y < -108);
    assert.ok(Math.abs(at.x) > 190 && Math.abs(at.x) < 210);
    assert.ok(Math.abs(at.x - Number(sparks[i]?.[0])) < 0.01);
    assert.ok(Math.abs(at.y - Number(sparks[i]?.[1])) < 0.01);
  }
});

void test('a fired coil leaves no arc hanging in the air when the wearer dies or enters the next level', (t) => {
  const { render, zap, effects, state, pony } = wire(t);
  state.perks = ['coil'];
  render(0);
  zap(1, 249);
  assert.equal(render(STEP).length, 1);
  state.phase = 'dead';
  pony.vanish(true);
  assert.equal(render(0).length, 0);
  effects.clear();
  state.phase = 'wave';
  pony.vanish(false);
  assert.equal(render(0).length, 0);
});
