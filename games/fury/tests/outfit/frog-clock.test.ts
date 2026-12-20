import assert from 'node:assert/strict';
import test from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { frogDelivery, rainOrder } from './frog-delivery';
import { DROP_TIME, stepGadgets } from '../../src/sim/gear/gadgets';
import { FISH_FLIGHT } from '../../src/sim/gear/freezer';
import { marchingSheep } from '../combat/entrants';

void test('a fridge fired at tick 866 lands the umbrella and its blast together exactly 96 ticks later', async (t) => {
  const { state, effects, sparks } = await frogDelivery(t);
  state.step = 866;
  state.time = state.step * STEP;
  marchingSheep(state, state.time + 1.56, 1);
  marchingSheep(state, state.time + 1.7, 1);
  marchingSheep(state, state.time + 2.1, -1);
  stepGadgets(state);
  const order = state.events.find((e) => e.type === 'gadget');
  if (!order?.frogs) assert.fail('Missing fridge volley');
  effects.fire(order, state.time);
  for (const tick of [961, 962, 963]) {
    state.step = tick;
    state.time = tick * STEP;
    stepGadgets(state);
    effects.update(state, STEP);
    const hit = state.events.filter(
      (e) => e.type === 'blast' && e.x < 0,
    ).length;
    assert.equal(hit, tick === 961 ? 0 : 1);
    assert.equal(sparks.length, hit, 'frogs landed at tick ' + tick);
  }
});

for (const win of [961, 962, 965]) {
  void test(`a draw crossing a boss win at tick ${win} keeps exactly the fish and frogs already paid for`, async (t) => {
    const { state, effects, sounds, sparks, at, drop } = await frogDelivery(t);
    state.phase = 'boss';
    drop(1);
    effects.fire(rainOrder(218), 905 * STEP);
    effects.fire(rainOrder(310), 906 * STEP);
    effects.fire(
      {
        type: 'gadget',
        id: 'fridge',
        side: -1,
        x: -400,
        delay: FISH_FLIGHT,
        target: 19,
      },
      941 * STEP,
    );
    at(960 * STEP);
    assert.equal(sounds.includes('beans-squish'), false);
    if (win > 962) {
      at(962 * STEP);
      assert.equal(sounds.at(-1), 'beans-squish');
    }
    assert.deepEqual(sparks, []);
    state.phase = 'clear';
    state.since = win * STEP;
    at(969 * STEP);
    at(978 * STEP);
    assert.equal(
      sounds.filter((cue) => cue === 'beans-squish').length,
      win >= 962 ? 1 : 0,
    );
    assert.equal(sparks.length, win === 965 ? 1 : 0);
    assert.equal(
      sounds.filter((cue) => cue === 'frog').length,
      win === 965 ? 1 : 0,
    );
  });
}

void test('the fridge lands on the last boss tick even if the next frame crosses its complete drop', async (t) => {
  const { state, effects, sounds, at } = await frogDelivery(t);
  state.phase = 'boss';
  effects.fire(
    { type: 'gadget', id: 'fridge', side: 1, x: 319, delay: DROP_TIME },
    723 * STEP,
  );
  at(782 * STEP);
  assert.deepEqual(sounds, ['fridge-fall']);
  state.phase = 'clear';
  state.since = 783 * STEP;
  at(787 * STEP);
  assert.deepEqual(sounds, ['fridge-fall', 'fridge-land']);
});
