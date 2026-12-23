import assert from 'node:assert/strict';
import test from 'node:test';
import { modsFor } from '../../../src/sim/gear/perks';
import { STEP } from '../../../src/sim/tuning';
import { marchingSheep } from '../../combat/entrants';
import { ponyRing } from '../pony-ring';
import { shoeTip } from '../shoe-tip';

void test('the third counted miss throws the tail forward and fires two jets only with Bean Propulsion', (t) => {
  for (const beans of [false, true]) {
    const { pony, state, step, draw } = ponyRing(t);
    if (beans) {
      state.perks = ['beans'];
      state.mods = modsFor(state.perks);
      state.pony.beansAt = 9;
    }
    const turns = [];
    const rig = pony.view.getChildByLabel(pony.rig.id);
    for (let tick = 0; tick < 88; tick++) {
      if (tick % 16 === 0) step('L');
      else step();
      draw();
      const rump = rig?.getChildByLabel('about-face', true);
      if (tick % 16 === 12) turns.push(rump?.visible ?? false);
      if (tick !== 44) continue;
      assert.equal(rig?.getChildrenByLabel('haunch', true).length, 2);
      assert.equal(
        rig?.getChildrenByLabel('afterburner', true).length,
        beans ? 2 : 0,
      );
      const tail = rig?.getChildByLabel('tail');
      const body = rig?.getChildByLabel('torso');
      assert.ok(tail && body && tail.zIndex > body.zIndex);
      assert.ok(shoeTip(pony, -1).x < -100);
    }
    assert.deepEqual(turns, [false, false, true, true, false]);
    assert.equal(state.tally.whiffs, 6);
  }
});

void test('the loaded saddle wraps between the two haunches and returns to full width after three misses', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  state.perks = ['beans', 'coil', 'valve'];
  state.mods = modsFor(state.perks);
  state.pony.beansAt = 9;
  draw();
  const pack = pony.view.getChildByLabel('harness', true);
  const rack = pony.view.getChildByLabel('broadside', true);
  const body = pack?.parent;
  if (!pack || !rack || !body) assert.fail('Missing tack');
  const positions: number[] = [];
  for (let tick = 0; tick < 66; tick++) {
    if (tick <= 32 && tick % 16 === 0) step('L');
    else step();
    draw();
    if (tick < 32) continue;
    positions.push(pack.x);
    if (tick !== 44) continue;
    const left = body.getChildByLabel('haunch');
    const near = pony.view.getChildByLabel('about-face', true);
    if (!left || !near) assert.fail('Saddle vanished behind both haunches');
    assert.ok(body.getChildIndex(left) < body.getChildIndex(pack));
    assert.ok(body.getChildIndex(pack) < body.getChildIndex(near));
    assert.equal(near.getChildByLabel('haunch')?.visible, true);
    assert.ok(pack.scale.x < 0.5);
    assert.ok(pack.scale.x * rack.scale.x > 0.7);
  }
  assert.deepEqual([pack.x, pack.scale.x, rack.x, rack.scale.x], [0, 1, 0, 1]);
  assert.ok(Math.max(...positions) > 20);
  for (const [i, x] of positions.entries()) {
    assert.ok(
      Math.abs(x - (positions[i - 1] ?? 0)) < 6,
      'saddle skipped at frame ' + i,
    );
  }
});

void test('a repeat turn after each coat change leaves the stain visible on the far haunch', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  state.tally.kills = 25;
  for (const stop of [0, 3, 6, 9, 12]) {
    pony.vanish(false);
    state.stop = stop;
    state.pony.whiffs = 0;
    for (let tick = 0; tick < 66; tick++) {
      if (tick <= 32 && tick % 16 === 0) step('L');
      else step();
      draw();
      if (tick !== 44) continue;
      const body = pony.view
        .getChildByLabel(pony.rig.id)
        ?.getChildByLabel('torso');
      const left = body?.getChildByLabel('haunch');
      const stain = body?.getChildByLabel('rump spatter');
      assert.ok(body && left?.visible && stain?.visible);
      assert.ok(body.getChildIndex(left) < body.getChildIndex(stain));
    }
  }
});

void test('a counter on either side interrupts the twist on its input tick and spits one shoe clear of a subsequent turn', (t) => {
  for (const side of [-1, 1] as const) {
    const { pony, state, step, draw } = ponyRing(t);
    state.perks = ['valve', 'coil'];
    state.mods = modsFor(state.perks);
    const attack = side === 1 ? 'R' : 'L';
    const opposite = side === 1 ? 'L' : 'R';
    for (let tick = 0; tick < 44; tick++) {
      if (tick % 16 === 0) step(opposite);
      else step();
      draw();
    }
    const rump = pony.view.getChildByLabel('about-face', true);
    assert.equal(rump?.visible, true);
    const harness = pony.view.getChildByLabel('harness', true);
    assert.ok(harness && harness.x > 20);
    marchingSheep(state, state.time + STEP, side);
    const hit = step(attack).find((ev) => ev.type === 'hit');
    assert.equal(hit?.side, side);
    const at = state.time;
    pony.strike(side, side * 69, -63, at);
    draw();
    assert.equal(rump?.visible, false);
    assert.equal(harness.x, 0);
    assert.equal(harness.scale.x, 1);
    assert.equal(Math.round(shoeTip(pony, side).x), side * 69);
    const shoe = pony.view.getChildByLabel('flying horseshoe', true);
    assert.equal(shoe?.visible, true);
    if (!shoe) throw new Error('Missing loose shoe');
    for (let tick = 1; tick <= 38; tick++) {
      if (tick === 4) step(opposite);
      else step();
      draw();
      const x = shoe.x * pony.view.scale.x;
      assert.ok(x * side < 0 && Math.abs(x) < 235);
    }
    assert.equal(shoe.visible, false);
    assert.equal(pony.view.scale.x, side);
  }
});
