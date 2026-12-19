import assert from 'node:assert/strict';
import test from 'node:test';
import { startRampage } from '../../../src/sim/combat/slay';
import { modsFor } from '../../../src/sim/gear/perks';
import { INVULN, STEP } from '../../../src/sim/tuning';
import { GADGETS, PERK_IDS } from '../../../src/sim/types/perk-ids';
import type { PonyView } from '../../../src/view/pony-view';
import { marchingSheep } from '../../combat/entrants';
import { ponyRing } from '../pony-ring';

function garment(pony: PonyView, label: string) {
  const layer = pony.view.getChildByLabel(label, true);
  if (!layer) assert.fail('Missing ' + label);
  return layer;
}

function eyes(pony: PonyView) {
  const head = pony.rig.slotIndex.get('head') ?? -1;
  return pony.rig.attachments[pony.pose.attachment[head] ?? -1];
}

function protection(pony: PonyView) {
  const aura = pony.view.filters?.[0];
  if (!aura) return 0;
  const group: unknown = aura.resources.passUniforms;
  if (!group || typeof group !== 'object' || !('uniforms' in group))
    assert.fail('Missing aura uniforms');
  const data = group.uniforms;
  if (!data || typeof data !== 'object' || !('uReach' in data))
    assert.fail('Missing aura reach');
  if (!(data.uReach instanceof Float32Array)) assert.fail('Invalid aura reach');
  return data.uReach[3];
}

void test('a full outfit after 280 kills leaves every slot its original colour and puts drips behind the gear on every coat', (t) => {
  const { pony, state, draw } = ponyRing(t);
  state.perks = [...PERK_IDS, ...GADGETS, ...GADGETS];
  state.tally.kills = 280;
  for (const stop of [0, 3, 6, 9]) {
    state.stop = stop;
    state.time += 1;
    draw();
    assert.deepEqual([...pony.pose.rgba], [...pony.rig.setupRgba]);
    assert.equal(garment(pony, 'head').tint, 0xffffff);
    assert.equal(garment(pony, 'pupil').tint, 0xffffff);
    assert.equal(garment(pony, 'harness').tint, 0xffffff);
    assert.equal(garment(pony, 'backLeg2').tint, 0xffffff);
    assert.equal(garment(pony, 'backLeg1').tint, 0xc6bca5);
    for (const [mark, coat, gear] of [
      ['belly drip', 'torso', 'harness'],
      ['tail drip', 'tail', 'breeching'],
    ] as const) {
      const slot = garment(pony, coat);
      const drop = garment(pony, mark);
      assert.equal(drop.parent, slot);
      assert.equal(drop.visible, true);
      assert.ok(
        slot.getChildIndex(drop) < slot.getChildIndex(garment(pony, gear)),
      );
      assert.equal(pony.view.getChildrenByLabel(mark, true).length, 1);
    }
    assert.equal(state.tally.hurts, 0);
    assert.equal(eyes(pony), 'head');
  }
  state.checkpoint.tally.kills = state.tally.kills;
  state.phase = 'intro';
  draw();
  assert.equal(garment(pony, 'belly drip').visible, false);
  assert.equal(garment(pony, 'tail drip').visible, false);
});

void test('a hanging drop swings after a buck and points back down without sliding off the belly or tinting the face', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  state.tally.kills = 50;
  for (let tick = 0; tick < 120; tick++) step();
  draw();
  const drop = garment(pony, 'belly drip');
  const down = () => drop.rotation + garment(pony, 'torso').rotation;
  const base = [drop.x, drop.y];
  const height = drop.height;
  assert.ok(Math.abs(down()) < 0.01);
  marchingSheep(state, state.time + STEP, -1);
  step('L');
  for (let tick = 0; tick < 8; tick++) step();
  draw();
  assert.ok(Math.abs(down()) > 0.24);
  assert.ok(drop.height > height + 1);
  assert.deepEqual([drop.x, drop.y], base);
  assert.equal(garment(pony, 'head').tint, 0xffffff);
  for (let tick = 0; tick < 54; tick++) step();
  draw();
  assert.ok(Math.abs(down()) < 0.01);
  assert.deepEqual([drop.x, drop.y, drop.height], [...base, height]);
});

void test('a helmet ricochet protects a healthy face with a steady outline and leaves the whole pony opaque until it expires', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  state.perks = ['helmet'];
  state.pony.helmet = true;
  draw();
  assert.equal(protection(pony), 0);
  marchingSheep(state, -0.3, 1);
  const ev = step().find((event) => event.type === 'block');
  if (!ev) assert.fail('Expected a helmet block');
  pony.outfit.cue(state, ev);
  for (let tick = 0; tick <= 72; tick++) {
    if (tick) step();
    draw();
    assert.equal(pony.view.alpha, 1);
    assert.equal(eyes(pony), 'head');
    assert.equal(state.pony.hearts, 3);
    if (tick < 56) assert.equal(protection(pony), 1);
  }
  assert.equal(protection(pony), 0);
});

void test('taking a hit from either lane keeps the recoil moving away from the attacker through an immediate turn', (t) => {
  for (const side of [-1, 1] as const) {
    const { pony, state, step, draw } = ponyRing(t);
    marchingSheep(state, -0.3, side);
    const ev = step().find((event) => event.type === 'hurt');
    if (!ev) assert.fail('Expected a hit');
    pony.hurt(state, ev);
    draw();
    for (let tick = 0; tick < 11; tick++) step();
    draw();
    assert.ok(pony.bodyX * side < -9);
    const before = structuredClone(state);
    for (const press of [1, -1, 1] as const) {
      pony.update(state, state.time, 0, 1, press);
      assert.equal(pony.view.scale.x, -press);
      assert.ok(pony.bodyX * side < -9, 'hit on ' + side + ', tap ' + press);
      assert.equal(pony.view.alpha, 1);
      assert.equal(protection(pony), 1);
      assert.equal(eyes(pony), 'face:singed');
    }
    assert.deepEqual(state, before);
    for (let tick = 11; tick < Math.round(INVULN / STEP); tick++) step();
    draw();
    assert.equal(protection(pony), 0);
    assert.equal(eyes(pony), 'head');
  }
});

void test('Spare Eyes stretches as the real buffered kick waits and folds back as the weapons recoil on the landing', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  state.perks = ['eyes', 'wig', 'helmet', 'coil', 'vows'];
  state.mods = modsFor(state.perks);
  state.pony.helmet = true;
  draw();
  const stalk = garment(pony, 'eyes');
  const rack = garment(pony, 'broadside');
  const helmet = garment(pony, 'helmet');
  const scale = helmet.scale.y;
  marchingSheep(state, 0.4, 1);
  step('R');
  draw();
  assert.equal(pony.view.scale.x, -1);
  for (let tick = 0; tick < 10; tick++) step();
  draw();
  assert.equal(state.pony.queued[1]?.bided, true);
  assert.ok(stalk.scale.y > 1.35);
  assert.equal(rack.y, 0);
  while (state.step < 42 && state.tally.kills === 0) step();
  draw();
  assert.equal(state.tally.kills, 1);
  assert.ok(stalk.scale.y < 0.8);
  for (let tick = 0; tick < 6; tick++) step();
  draw();
  assert.ok(rack.y > 2);
  assert.equal(helmet.scale.y, scale);
  for (let tick = 0; tick < 53; tick++) step();
  draw();
  assert.equal(rack.y, 0);
  assert.ok(stalk.scale.y > 0.95 && stalk.scale.y < 1.05);
});

void test('a rampage keeps the blue rim until protection expires and leaves the flames and lowered visor afterwards', (t) => {
  const { pony, state, step, draw } = ponyRing(t);
  state.perks = ['helmet', 'disco', 'coil'];
  state.pony.helmet = true;
  draw();
  marchingSheep(state, -0.3, 1);
  const block = step().find((event) => event.type === 'block');
  if (!block) assert.fail('Expected blocked contact');
  pony.outfit.cue(state, block);
  startRampage(state, 6);
  const rack = garment(pony, 'broadside');
  for (let tick = 0; tick < 6; tick++) step();
  draw();
  assert.equal(protection(pony), 1);
  assert.equal(eyes(pony), 'face:shades');
  assert.ok(rack.y < -1.6);
  const edge = pony.view.filters?.[0];
  pony.update(state, state.time, 0, 1, 1);
  assert.ok(rack.y > 1.6);
  for (let tick = 0; tick < 70; tick++) step();
  draw();
  assert.equal(protection(pony), 0);
  assert.equal(pony.view.filters?.[0], edge);
  assert.equal(pony.view.alpha, 1);
  assert.equal(garment(pony, 'disco').y, -13);
  assert.equal(rack.y, 0);
});

void test('a fully lit pony keeps the tallest flame and rim while the sides and ground reserve only the shader reach', (t) => {
  const { pony, state } = ponyRing(t);
  pony.view.isRenderGroup = true;
  const area = pony.view.getLocalBounds().rectangle.clone();
  pony.view.boundsArea = area;
  area.x = -140;
  area.y = -290;
  area.width = 280;
  area.height = 290;
  state.meter.rage = 1;
  pony.update(state, 0, 0, 2);
  const filter = pony.view.filters?.[0];
  if (!filter) assert.fail('No rage outline');
  const fire = pony.view.getFastGlobalBounds();
  const bounds = pony.view.getFastGlobalBounds(true, fire);
  assert.equal(bounds, fire);
  // At 2x the 140 px search rises by at most 18/20, leaning by 12% of that rise.
  assert.ok(area.y - fire.minY + filter.padding >= 126);
  assert.ok(filter.padding >= 16 && filter.padding <= 20);
  assert.deepEqual(
    [fire.minX, fire.maxX, fire.maxY],
    [area.left, area.right, area.bottom],
  );
  area.width = 780;
  const wide = pony.view.getFastGlobalBounds(true);
  assert.equal(wide.width, 780);
  assert.equal(wide.height, wide.width);
  state.meter.rage = 0;
  state.pony.invuln = 1;
  pony.update(state, 0, 0, 2);
  assert.equal(pony.view.getFastGlobalBounds().minY, area.y);
  assert.equal(filter.padding, 11);
});
