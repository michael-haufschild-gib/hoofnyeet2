import assert from 'node:assert/strict';
import test from 'node:test';
import { SWEEP_TIME } from '../../src/sim/combat/supers';
import { weaponStage } from '../support/weapon-stage';
void test('the black hole takes a live sheep straight from the march and stretched limbs keep moving until it disappears', async (t) => {
  const { show, feed, actors, cues } = await weaponStage(t);
  show.fire('vortex', 1);
  const player = feed();
  const body = player.view;
  assert.equal(body.parent === actors, true);
  const startX = Math.abs(body.scale.x);
  const startY = body.scale.y;
  show.update(0.1);
  const firstY = player.contact.y;
  show.update(0.2);
  assert.notEqual(player.contact.y, firstY);
  assert.ok(Math.abs(body.scale.x) < startX * 0.8);
  assert.ok(body.scale.y > startY * 1.3);
  show.update(0.35);
  assert.equal(body.destroyed, true);
  assert.deepEqual(cues, ['vortex-open', 'vortex-suck']);
  show.update(1.3);
  assert.deepEqual(cues, ['vortex-open', 'vortex-suck', 'vortex-belch']);
  assert.equal(actors.children.length, 0);
});

void test('the last tick of a swept lane still lands in the same black hole before the one return splash', async (t) => {
  const { show, feed, actors, cues, splash } = await weaponStage(t);
  show.fire('vortex', 1);
  show.update(SWEEP_TIME - 1 / 120);
  assert.deepEqual(cues, ['vortex-open']);
  const late = feed();
  show.update(0.05);
  assert.equal(late.view.destroyed, false);
  show.update(0.08);
  assert.equal(late.view.destroyed, true);
  assert.deepEqual(cues, ['vortex-open', 'vortex-suck', 'vortex-belch']);
  assert.equal(splash.length, 1);
  show.update(0.4);
  assert.equal(actors.children.length, 0);
});

void test('a new run frees the open accretion disc, all its captured joints and the pending sound together', async (t) => {
  const { show, feed, actors, cues } = await weaponStage(t);
  show.fire('vortex', 1);
  const first = feed();
  const second = feed();
  show.update(0.08);
  const disc = actors.getChildByLabel('accretion', true);
  if (!disc) throw new Error('Missing disc');
  show.clear();
  show.update(1.8);
  assert.equal(disc.destroyed, true);
  assert.equal(actors.children.length, 0);
  assert.deepEqual([first.view.destroyed, second.view.destroyed], [true, true]);
  assert.deepEqual(cues, ['vortex-open']);
});

void test('a nuclear shadow darkens once without strobing while the blast crosses the lane', async (t) => {
  const { show, feed, actors } = await weaponStage(t);
  show.fire('nuke', 1);
  feed();
  const victim = actors.children.find((body) => body.zIndex === -2);
  if (!victim) throw new Error('Missing victim');
  let light = 0xffffff;
  for (let i = 0; i < 14; i++) {
    show.update(1 / 120);
    assert.ok(victim.tint <= light);
    light = victim.tint;
  }
  assert.equal(light, 0);
});
