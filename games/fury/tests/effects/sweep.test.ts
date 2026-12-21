import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { SWEEP_TIME } from '../../src/sim/combat/supers';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Banner } from '../../src/view/banner';
import { Gauge } from '../../src/view/controls/gauge';
import { Hud } from '../../src/view/hud';
import { directShow } from '../../src/view/showrunner';
import { commandArena, marchingSheep, playButtons } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { leadToFinal, waitForSlot } from '../lessons/player';
import { settledTap } from '../rhythm/fingering';
import { announcerStage } from '../support/announcer';
import { posterLines } from '../support/lettering';
import { weaponStage } from '../support/weapon-stage';

async function billing(t: TestContext) {
  const { show, cues } = announcerStage();
  const stage = await weaponStage(t, 320, 568);
  show.supers = stage.show;
  show.banner = new Banner();
  const hud = new Hud(stage.art);
  t.after(() => {
    show.art.dispose();
    show.banner.view.destroy({ children: true, context: true });
    hud.view.destroy({ children: true });
  });
  const auto = hud.view.children.find((child) => child instanceof Gauge);
  if (!auto) assert.fail('Missing AUTO gauge');
  const lines = () =>
    posterLines(show.banner.view.children).map((word) =>
      word.text.replaceAll('\n', ' '),
    );
  return { show, stage, hud, auto, lines, cues };
}

// Seed 11's level 25 carry, with the same presses and no perks needed for the race.
async function bath(t: TestContext, auto: number) {
  const rig = await billing(t);
  const { show, stage } = rig;
  const seed = 11;
  const resume = createFury({ seed }).checkpoint;
  resume.stop = 24;
  resume.auto = auto;
  resume.tally.hits = 804;
  resume.tally.lastSpecial = { atHit: 776, uses: 70 };
  resume.tally.orbitalAt = 58;
  resume.tally.drawnSpecial = 'napalm';
  const s = createFury({ seed, resume });
  for (const [at, key] of [
    [201, 'R'],
    [241, 'L'],
    [302, 'R'],
    [342, 'L'],
  ] as const) {
    waitForSlot(s, at - 1);
    for (const event of playButtons(s, key))
      if (event.type === 'armed') directShow(show, s, event);
  }
  waitForSlot(s, 409);
  const attack = settledTap(s).find((e) => e.type === 'special');
  if (attack?.stage !== 'fire') assert.fail('Missing paid move');
  assert.equal(s.meter.special?.startTick, 414);
  assert.equal(attack.id, 'napalm');
  directShow(show, s, attack);
  waitForSlot(s, 430);
  playButtons(s, 'L');
  waitForSlot(s, 465);
  show.banner.update(s, stage.layout, 51 * STEP);
  return { ...rig, s, events: playButtons(s, 'R') };
}

void test('Piano Rain hits at tick 466 and turns the AUTO gauge while Neigh-Palm still owns both lines at 490', async (t) => {
  const { stage, show, hud, auto, lines, s, events, cues } = await bath(
    t,
    0.731,
  );
  const volley = events.find((e) => e.type === 'super');
  if (!volley) assert.fail('Missing AUTO volley');
  assert.equal(volley.weapon, 'piano');
  assert.equal(events.filter((e) => e.type === 'kill').length, 3);
  directShow(show, s, volley);
  assert.deepEqual(stage.cues, ['rain-wind', 'rain-diva']);
  assert.deepEqual(cues, ['super-wood']);
  waitForSlot(s, 490);
  show.supers.update(24 * STEP);
  assert.equal(stage.actors.children[0]?.children.length, 1);
  for (const layout of [stage.layout, standsLayout(568, 320)]) {
    hud.update(s, layout, STEP);
    assert.equal(auto.title.text, 'AUTO · DENTAL PLAN');
    show.banner.update(s, layout, layout.portrait ? 25 * STEP : 0);
    assert.deepEqual(lines(), ['NEIGH-PALM', 'THE DUCK HAS AIR SUPERIORITY']);
  }
  waitForSlot(s, 553);
  show.banner.update(s, stage.layout, 63 * STEP);
  assert.equal(show.banner.speaking, false);
});

void test('Piano Rain arms on the final Neigh-Palm tick without reclaiming the sky and calls its first guard volley', async (t) => {
  const { stage, show, hud, auto, lines, s } = await bath(t, 0.52);
  waitForSlot(s, 574);
  show.banner.update(s, stage.layout, 109 * STEP);
  const armed = playButtons(s).find((e) => e.type === 'armed');
  if (!armed) assert.fail('Missing charge');
  directShow(show, s, armed);
  hud.update(s, stage.layout, STEP);
  assert.equal(auto.title.text, 'NEXT KICK · PIANO RAIN');
  show.banner.update(s, stage.layout, STEP);
  assert.deepEqual(lines(), []);
  const volley = playButtons(s, 'R').find((e) => e.type === 'super');
  if (!volley) assert.fail('Missing guard volley');
  assert.equal(s.meter.special, undefined);
  directShow(show, s, volley);
  show.banner.update(s, stage.layout, STEP);
  assert.deepEqual(lines(), ['PIANO RAIN', 'ALL THE WRONG NOTES']);
});

void test('an AUTO sweep after the POWER title fades leaves the last strike clear', async (t) => {
  const { stage, show, lines } = await billing(t);
  const s = commandArena();
  leadToFinal(s, 'LLRR.LLR');
  const attack = settledTap(s).find((e) => e.type === 'special');
  if (attack?.stage !== 'fire') assert.fail('Missing command');
  assert.equal(attack.footwork?.code, 'LLRR.LLR');
  directShow(show, s, attack);
  waitForSlot(s, s.step + 169);
  show.banner.update(s, stage.layout, 169 * STEP);
  marchingSheep(s, s.time + 0.8, 1);
  s.meter.armed = true;
  s.meter.meter = 1;
  const volley = playButtons(s, 'R').find((e) => e.type === 'super');
  if (!volley) assert.fail('Missing sweep');
  directShow(show, s, volley);
  show.banner.update(s, stage.layout, STEP);
  assert.deepEqual(stage.cues, ['chipper']);
  assert.deepEqual(lines(), []);
});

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
