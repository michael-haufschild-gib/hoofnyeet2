import assert from 'node:assert/strict';
import test from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { frogDelivery, rainOrder } from './frog-delivery';
import { DROP_TIME, frogFlight } from '../../src/sim/gear/gadgets';
import { stepFury } from '../../src/sim/sim';
import { FISH_FLIGHT, OPEN_DOOR } from '../../src/sim/gear/freezer';
import { laneDepth, laneRise } from '../../src/view/players/runway';

void test('the loaded fridge throws its actual door and umbrella frogs across a bent lane while the frog king stays in the egg tray', async (t) => {
  const { at, drop, part, sounds, sparks, litter } = await frogDelivery(t);
  drop(1, [240, 330, 395]);
  const door = part('door');
  const freezer = part('freezer');
  assert.equal(door.parent === freezer, true);
  at(0.33);
  assert.ok(Math.abs(door.scale.x) < 77 / 144);
  at(DROP_TIME);
  assert.deepEqual(sounds, ['fridge-fall', 'fridge-land', 'spring-croak']);
  assert.equal(door.parent === part('umbrella frog').parent, true);
  assert.equal(part('egg prince').visible, true);
  const crown = part('egg prince');
  assert.equal(crown.parent === freezer, true);
  const tray = part('crisper');
  const initial = door.x;
  at(DROP_TIME + 0.15);
  assert.equal(door.parent?.label, 'blown hatch');
  const flight = part('umbrella frog').parent;
  assert.equal(flight?.parent === part('coldcase').parent, true);
  assert.ok(flight && flight.zIndex < 0, 'never cover a jugglable prize');
  assert.notEqual(door.x, initial);
  assert.ok(Math.abs(crown.x - tray.x) < 8);
  assert.ok(crown.y < tray.y);
  assert.equal(sparks.length, 0);
  const range = [240, 330, 395];
  for (const [i, d] of range.entries()) {
    at(DROP_TIME + frogFlight(i) - 0.001);
    assert.equal(sparks.length, i);
    at(DROP_TIME + frogFlight(i));
    const depth = laneDepth(290, d);
    assert.deepEqual(sparks[i], [-d + depth, -20 - laneRise(depth)]);
    assert.equal(litter.view.children[i]?.x, -d + depth);
  }
  at(1.18);
  assert.equal(crown.visible, true);
  assert.equal(door.visible, false);
  assert.equal(sounds.filter((c) => c === 'frog').length, 3);
});

void test('repeated fridge drops throw the same hatch above impact spray and away from the pony without growing the cast', async (t) => {
  const { at, drop, state, part, effects, litter } = await frogDelivery(t);
  drop(1, [235, 288, 340]);
  const door = part('door');
  const hatch = part('blown hatch');
  const flight = part('umbrella frog').parent;
  const layer = hatch.parent;
  if (!layer || !flight) assert.fail('Missing fridge layers');
  const spray = layer.addChild(litter.view);
  const count = layer.children.length;
  for (let i = 0; i < 12; i++) {
    const single = i % 2 === 1;
    effects.clear();
    state.time = 0;
    drop(single ? -1 : 1, single ? [230] : [242, 270, 330]);
    assert.equal(door.parent === part('freezer'), true);
    layer.addChild(spray);
    at(DROP_TIME + 0.2);
    assert.equal(door.parent === hatch, true);
    assert.equal(layer.children.at(-1) === hatch, true);
    assert.ok(door.x < 0 && door.y < -125);
    assert.equal(layer.children.length, count);
    assert.equal(flight.children.length, 3);
    assert.equal(
      flight.children.filter((c) => c.visible).length,
      single ? 1 : 3,
    );
    at(1.16);
    assert.equal(hatch.visible, false);
    assert.equal(flight.visible, false);
  }
});

void test('firing a fish back over the left fridge and changing aspect never redirect the right-bound frogs', async (t) => {
  const { at, drop, effects, sparks, sounds, layout } = await frogDelivery(t);
  drop(-1, [244, 380]);
  at(DROP_TIME);
  const time = DROP_TIME + OPEN_DOOR;
  effects.fire(
    {
      type: 'gadget',
      id: 'fridge',
      side: -1,
      x: -400,
      delay: FISH_FLIGHT,
      target: 19,
    },
    time,
  );
  at(time);
  layout.span = 610;
  at(DROP_TIME + 0.6);
  assert.deepEqual(sparks, [
    [244, -20],
    [380, -20],
  ]);
  assert.deepEqual(
    sounds.filter((c) => c === 'frog'),
    ['frog', 'frog'],
  );
});

void test('dying mid-volley cancels unsounded landings and leaves a working hinge on the next ordinary fridge', async (t) => {
  const { at, drop, state, effects, part, sparks, sounds } =
    await frogDelivery(t);
  drop(1, [310, 390]);
  at(0.6);
  const door = part('door');
  const hatch = part('blown hatch');
  assert.equal(hatch.visible, true);
  state.phase = 'dead';
  at(0.62);
  assert.equal(hatch.visible, false);
  effects.clear();
  state.phase = 'wave';
  state.time = 0;
  drop(-1);
  at(1.1);
  assert.equal(door.parent === part('freezer'), true);
  assert.equal(door.visible, true);
  assert.equal(part('egg prince').visible, false);
  assert.equal(sparks.length, 0);
  assert.deepEqual(sounds, [
    'fridge-fall',
    'fridge-land',
    'spring-croak',
    'fridge-fall',
    'fridge-land',
  ]);
});

void test('a lone frog still falls straight down on its own lane and opens a separately posed umbrella before landing', async (t) => {
  const { at, part, effects, sparks, sounds } = await frogDelivery(t);
  effects.fire(rainOrder(228), 0);
  const cloth = part('parasol');
  const size = cloth.scale.x;
  at(0.36);
  assert.ok(cloth.scale.x > size);
  assert.equal(sparks.length, 0);
  const depth = laneDepth(290, 228);
  at(DROP_TIME - 0.0001);
  const rider = part('umbrella frog');
  const feet = rider.y + 118 * rider.scale.y + laneRise(depth);
  assert.ok(Math.abs(feet) < 2, 'folded legs missed the track at ' + feet);
  at(DROP_TIME);
  assert.deepEqual(sparks, [[228 - depth, -20 - laneRise(depth)]]);
  assert.deepEqual(sounds, ['frog']);
});

void test('a paused volley cannot bank extra landings and one skipped frame still delivers three MK3 frogs exactly once', async (t) => {
  const { drop, at, state, effects, sounds, part, sparks } =
    await frogDelivery(t);
  drop(1, [250, 300, 370]);
  at(0.61);
  const first = part('umbrella frog');
  const pose = [first.x, first.y, first.rotation];
  for (let i = 0; i < 5; i++) effects.update(state, 0);
  assert.deepEqual([first.x, first.y, first.rotation], pose);
  assert.equal(sparks.length, 0);
  state.time = 1.23;
  effects.update(state, 0.05);
  for (let i = 0; i < 7; i++) effects.update(state, 0);
  assert.equal(sparks.length, 3);
  assert.deepEqual(sounds, [
    'fridge-fall',
    'fridge-land',
    'spring-croak',
    'frog',
    'frog',
    'frog',
  ]);
  assert.equal(first.visible, false);
  assert.equal(part('blown hatch').visible, false);
});

void test('a frog that never landed before death is silent on the frozen frame and can rain again on the retry', async (t) => {
  const { state, effects, sounds, sparks, at } = await frogDelivery(t);
  const ev = rainOrder(320);
  effects.fire(ev, 0);
  at(0.25);
  const frog = effects.view.children.at(-1);
  state.phase = 'dead';
  effects.update(state, 0.15);
  effects.update(state, 0.15);
  assert.deepEqual(sounds, []);
  assert.equal(frog?.visible, false);
  effects.clear();
  state.phase = 'wave';
  state.time = 0;
  effects.fire(ev, 0);
  at(0.44);
  assert.equal(frog?.visible, true);
  state.time = DROP_TIME;
  effects.update(state, 0.01);
  assert.equal(frog?.visible, false);
  assert.equal(sparks.length, 1);
});

void test('a capped display frame still lands a rain of three frogs on their recorded strike times and only once', async (t) => {
  const { state, effects, sounds, sparks } = await frogDelivery(t);
  for (let i = 0; i < 3; i++) {
    effects.fire(rainOrder(-280 - i * 10, DROP_TIME + i * 0.08), 0);
  }
  state.time = 0.59;
  effects.update(state, 0.03);
  effects.update(state, 0);
  assert.deepEqual(sounds, ['frog', 'frog']);
  state.time = 0.67;
  effects.update(state, 0.03);
  assert.equal(sparks.length, 3);
  state.time = 0.98;
  effects.update(state, 0.24);
  assert.deepEqual(sounds, ['frog', 'frog', 'frog']);
});

void test('a boss clear during a capped frame keeps the finishing frog and cancels later rain and passengers', async (t) => {
  const { state, effects, sounds, sparks, at, drop } = await frogDelivery(t);
  state.phase = 'boss';
  drop(1, [235, 275, 315]);
  effects.fire(rainOrder(280), 0.45);
  state.step = 95;
  at(state.step * STEP);
  stepFury(state);
  assert.equal(state.phase, 'clear');
  assert.equal(state.since, DROP_TIME + frogFlight(0));
  assert.equal(state.freezer, undefined);
  state.time = 1.1;
  effects.update(state, 0.05);
  at(1.3);
  assert.equal(sparks.length, 1);
  assert.deepEqual(sounds, [
    'fridge-fall',
    'fridge-land',
    'spring-croak',
    'frog',
  ]);
});
