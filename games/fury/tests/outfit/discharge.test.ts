import { plasmaTerminal } from '../support/plasma';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FISH_FLIGHT, OPEN_DOOR } from '../../src/sim/gear/freezer';
import { DROP_TIME } from '../../src/sim/gear/gadgets';
import { STEP } from '../../src/sim/tuning';
import { GADGETS, PERK_IDS } from '../../src/sim/types/perk-ids';
import type { Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { FuryArt } from '../../src/view/art';
import { marchingSheep } from '../combat/entrants';
import { Gizmos } from '../../src/view/gear/gizmos';
import type { Theatre } from '../../src/view/supers/weapon';
import { ponyRing } from '../rigs/pony-ring';

function wire(t: TestContext) {
  const actors = new Litter().view;
  const world = new Litter().view;
  const { pony, state, draw, step } = ponyRing(t);
  const sparks: number[][] = [];
  const art = new FuryArt();
  const sounds: string[] = [];
  const on = {
    art,
    cues: {
      play(id: string) {
        sounds.push(id);
      },
    },
    roll: () => 0.5,
    gore: { spray: (x: number, y: number) => sparks.push([x, y]) },
    stage: { layout: { span: 290 }, actors, fx: world },
  } as unknown as Theatre;
  const cast = new CastView(actors, actors, art);
  const effects = new Gizmos(on, pony.outfit, cast);
  world.addChild(actors, effects.view);
  actors.addChild(pony.view);
  world.scale.set(0.83);
  world.rotation = 0.04;
  world.position.set(163, 298);
  actors.position.set(8, -10);
  actors.rotation = -0.03;
  t.after(() => {
    effects.clear();
    cast.clear();
    art.dispose();
    pony.view.removeFromParent();
    world.destroy({ children: true });
  });
  function zap(side: Side, x: number, target = 0) {
    const event = {
      type: 'gadget',
      id: 'coil',
      side,
      x,
      delay: 0,
      target,
    } as const;
    pony.outfit.cue(state, event);
    return effects.fire(event, state.time);
  }
  function render(dt: number) {
    draw();
    effects.update(state, dt);
    return effects.view.children.filter(
      (c) => c.label === 'plasma' && c.visible,
    );
  }
  return {
    render,
    zap,
    effects,
    sparks,
    sounds,
    state,
    step,
    pony,
    world,
    cast,
    actors,
  };
}

void test('a twin zap throws two arcs but only one crack and one shout per firing, including after a reset', (t) => {
  const { render, zap, effects, sounds, state } = wire(t);
  state.perks = ['coil', 'coil', 'coil'];
  render(0);
  assert.equal(zap(-1, -270), true);
  assert.equal(zap(1, 265), false);
  assert.equal(render(0).length, 2);
  assert.deepEqual(sounds, ['zap']);
  state.time += 9;
  assert.equal(zap(1, 290), true);
  effects.clear();
  assert.equal(zap(1, 290), true);
  assert.deepEqual(sounds, ['zap', 'zap', 'zap']);
});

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
      const pin = plasmaTerminal(beam, -1);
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
    const tip = plasmaTerminal(ray, 1);
    if (!tip) assert.fail('Detached spark');
    const at = effects.view.toLocal(tip);
    assert.ok(at.y < -108);
    assert.ok(Math.abs(at.x) > 190 && Math.abs(at.x) < 210);
    assert.ok(Math.abs(at.x - Number(sparks[i]?.[0])) < 0.01);
    assert.ok(Math.abs(at.y - Number(sparks[i]?.[1])) < 0.01);
  }
});

void test('the second coil terminal follows a live sheep on the sloped lane then holds the point of impact through the flash', (t) => {
  const { render, zap, state, cast, effects, actors } = wire(t);
  state.perks = ['coil'];
  render(0);
  const ewe = marchingSheep(state, 1.42, 1);
  cast.enter(state, ewe.uid, 290);
  zap(1, ewe.x, ewe.uid);
  const point = { x: 0, y: 0 };
  let before = 0;
  for (let frame = 0; frame < 6; frame++) {
    actors.rotation += 0.019;
    cast.update(state, state.time + frame * 0.012, 0.012, 290);
    const ray = render(0.012)[0];
    if (!ray) assert.fail('lost the arc');
    assert.equal(cast.target(ewe.uid, 1, effects.view, point), true);
    const world = plasmaTerminal(ray, 1);
    if (!world) assert.fail('lost the spark');
    const tip = effects.view.toLocal(world);
    assert.ok(Math.hypot(point.x - tip.x, point.y - tip.y) < 0.01);
    if (frame === 0) before = point.y;
  }
  assert.ok(Math.abs(point.y - before) > 3);
  cast.clear();
  const last = render(0.03)[0];
  if (!last) assert.fail('lost the afterglow');
  const world = plasmaTerminal(last, 1);
  if (!world) assert.fail('lost the afterglow terminal');
  const hit = effects.view.toLocal(world);
  assert.ok(Math.hypot(point.x - hit.x, point.y - hit.y) < 0.01);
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
void test('a glove or goose lands on the live flank on both slopes and the shoulder stays attached through recoil', (t) => {
  for (const id of ['cod', 'honk'] as const) {
    const { world, state, pony, actors, cast, effects, render } = wire(t);
    state.perks = [id];
    render(0);
    for (const side of [-1, 1] as const) {
      const ewe = marchingSheep(state, 1.43, side);
      cast.enter(state, ewe.uid, 290);
      const ev = {
        type: 'gadget',
        id,
        x: ewe.x,
        side,
        target: ewe.uid,
        delay: 0,
      } as const;
      pony.outfit.cue(state, ev);
      effects.fire(ev, state.time);
      const tip = world.getChildByLabel(id + ' striker', true);
      const arm = tip?.parent;
      const shoulder = arm?.children[0];
      if (!tip || !arm || !shoulder) assert.fail(id + ' is missing');
      const to = { x: 0, y: 0 };
      const from = { x: 0, y: 0 };
      for (const frame of [0, 1, 2, 3, 4, 5, 6, 7]) {
        actors.rotation += 0.023;
        cast.update(state, state.time + frame * 0.016, 0.016, 290);
        render(0.016);
        assert.equal(arm.visible, true);
        assert.equal(cast.target(ewe.uid, side, arm, to), true);
        assert.equal(pony.outfit.muzzle(id, arm, from), true);
        assert.ok(Math.hypot(shoulder.x - from.x, shoulder.y - from.y) < 0.01);
        const gap = Math.hypot(tip.x - to.x, tip.y - to.y);
        if (frame < 4) assert.ok(gap < 0.01);
        if (frame === 7) assert.ok(gap > 5);
      }
      render(0.41);
      render(0);
      assert.equal(arm.visible, false);
      cast.clear();
    }
  }
});

void test('a falling fridge opens on impact then its mackerel bites the tagged sheep through a camera turn and disappears on death', (t) => {
  const { world, actors, sounds, state, cast, effects, render, pony } = wire(t);
  const drop = {
    type: 'gadget',
    id: 'fridge',
    side: 1,
    x: 360,
    delay: DROP_TIME,
  } as const;
  effects.fire(drop, 0);
  render(0);
  const fridge = actors.getChildByLabel('coldcase', true);
  const fish = world.getChildByLabel('mackerel', true);
  const counter = world.getChildByLabel('fish counter', true);
  if (!fridge || !fish || !counter) assert.fail('Missing freezer or fish');
  assert.equal(fridge.visible, true);
  assert.equal(counter.parent === actors, true);
  assert.ok(counter.zIndex < pony.view.zIndex);
  assert.equal(counter.visible, false);
  assert.deepEqual(sounds, ['fridge-fall']);
  state.time = DROP_TIME;
  render(0.02);
  const ewe = marchingSheep(state, 1.8, -1);
  cast.enter(state, ewe.uid, 290);
  const start = DROP_TIME + OPEN_DOOR;
  effects.fire(
    { ...drop, side: -1, target: ewe.uid, x: ewe.x, delay: FISH_FLIGHT },
    start,
  );
  const point = { x: 0, y: 0 };
  for (const phase of [0.1, 0.52, 1]) {
    state.time = start + phase * FISH_FLIGHT;
    actors.rotation -= 0.04;
    cast.update(state, state.time, 0.03, 290);
    render(0.03);
    assert.equal(cast.target(ewe.uid, -1, world, point), true);
    assert.equal(counter.visible, true);
    const here = world.toLocal({ x: 0, y: 0 }, fish);
    const gap = Math.hypot(point.x - here.x, point.y - here.y);
    if (phase === 1) assert.ok(gap < 0.01);
    else assert.ok(gap > 30);
  }
  assert.deepEqual(sounds, [
    'fridge-fall',
    'fridge-land',
    'glove-boing',
    'beans-squish',
  ]);
  state.phase = 'dead';
  render(0);
  assert.equal(fridge.visible, false);
  assert.equal(counter.visible, false);
});

void test('a boss defeated during delivery cancels a later crash or bite without muting a landed shot', (t) => {
  for (const end of [0.48, 0.82, 0.91]) {
    const { state, effects, sounds, render } = wire(t);
    const drop = {
      type: 'gadget',
      id: 'fridge',
      side: 1,
      x: 336,
      delay: DROP_TIME,
    } as const;
    effects.fire(drop, 0);
    render(0);
    const expected = ['fridge-fall'];
    if (end > DROP_TIME) {
      state.time = DROP_TIME;
      render(0.02);
      const start = DROP_TIME + OPEN_DOOR;
      effects.fire({ ...drop, delay: FISH_FLIGHT, target: 39 }, start);
      expected.push('fridge-land', 'glove-boing');
      if (end >= start + FISH_FLIGHT) expected.push('beans-squish');
    }
    state.phase = 'clear';
    state.since = end;
    delete state.freezer;
    state.time = 1.05;
    render(0.05);
    render(0);
    assert.deepEqual(sounds, expected);
  }
});
