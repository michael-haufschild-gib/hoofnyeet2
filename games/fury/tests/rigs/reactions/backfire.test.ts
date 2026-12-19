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

void test('a counter on either side interrupts the twist on its input tick and spits one shoe clear of a subsequent turn', (t) => {
  for (const side of [-1, 1] as const) {
    const { pony, state, step, draw } = ponyRing(t);
    const attack = side === 1 ? 'R' : 'L';
    const opposite = side === 1 ? 'L' : 'R';
    for (let tick = 0; tick < 44; tick++) {
      if (tick % 16 === 0) step(opposite);
      else step();
      draw();
    }
    const rump = pony.view.getChildByLabel('about-face', true);
    assert.equal(rump?.visible, true);
    marchingSheep(state, state.time + STEP, side);
    const hit = step(attack).find((ev) => ev.type === 'hit');
    assert.equal(hit?.side, side);
    const at = state.time;
    pony.strike(side, side * 69, -63, at);
    draw();
    assert.equal(rump?.visible, false);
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
