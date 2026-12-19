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

function shapes(view: object): readonly unknown[] {
  if ('context' in view) {
    const ink = view.context;
    if (
      ink &&
      typeof ink === 'object' &&
      'instructions' in ink &&
      Array.isArray(ink.instructions)
    )
      return ink.instructions;
  }
  throw new Error('Missing painted effect');
}

void test('the sun fades its two floor lights without redrawing them on the way in or out', async (t) => {
  const { show, actors, cues } = await weaponStage(t);
  show.fire('sun', -1);
  const glow = actors.children[0]?.children[0];
  if (!glow) throw new Error('Missing sunlight');
  assert.equal(glow.alpha, 0);
  show.update(0.125);
  const [ground, air] = shapes(glow);
  assert.equal(shapes(glow).length, 2);
  assert.equal(glow.alpha, 0.46875);
  assert.equal(glow.getLocalBounds().minX, -820);
  assert.equal(glow.getLocalBounds().maxY, 80);
  show.update(1);
  assert.equal(glow.alpha, 1);
  show.update(0.5);
  assert.ok(Math.abs(glow.alpha - 0.5) < 0.00001);
  assert.equal(shapes(glow)[0], ground);
  assert.equal(shapes(glow)[1], air);
  assert.deepEqual(cues, ['sun-ignite', 'sun-nuke']);
  show.update(0.2);
  assert.equal(glow.destroyed, true);
  assert.equal(actors.children.length, 0);
});

void test('the saucer keeps the beam on the hatch and the pool on the floor until the jam drops', async (t) => {
  const { show, actors, cues, feed } = await weaponStage(t);
  show.fire('ufo', 1);
  const flight = actors.children[0];
  if (!flight) throw new Error('Missing abduction');
  const [beam, pool, saucer] = flight.children;
  if (!beam || !pool || !saucer) throw new Error('Missing tractor light');
  assert.equal(beam.visible, false);
  assert.equal(pool.visible, false);
  feed(0.55);
  show.update(0.1);
  const [wide, core] = shapes(beam);
  const [oval] = shapes(pool);
  assert.equal(shapes(beam).length, 2);
  assert.equal(shapes(pool).length, 1);
  assert.equal(beam.visible, true);
  assert.equal(pool.visible, true);
  assert.equal(beam.alpha, 0.5);
  assert.equal(pool.alpha, 0.5);
  const first = saucer.x;
  for (const dt of [0.1, 0.6, 0.54]) {
    show.update(dt);
    assert.equal(beam.alpha, 1);
    assert.equal(beam.x, saucer.x);
    assert.equal(beam.y, saucer.y + 70);
    assert.equal(beam.y + beam.scale.y, 14);
    assert.equal(pool.x, saucer.x);
    assert.equal(pool.getLocalBounds().maxY, 32);
    assert.equal(shapes(beam)[0], wide);
    assert.equal(shapes(beam)[1], core);
    assert.equal(shapes(pool)[0], oval);
  }
  assert.ok(saucer.x > first);
  show.update(0.02);
  assert.equal(beam.visible, false);
  assert.equal(pool.visible, false);
  assert.equal(saucer.visible, true);
  assert.deepEqual(cues, ['ufo', 'ufo-suck', 'ufo-sneeze']);
  show.update(0.6);
  assert.equal(cues.at(-1), 'ufo-squish');
  show.update(0.2);
  assert.equal(beam.destroyed, true);
  assert.equal(pool.destroyed, true);
  assert.equal(actors.children.length, 0);
});
