import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { FuryCue } from '../../src/audio/cues';
import { slay, startRampage } from '../../src/sim/combat/slay';
import { Litter } from '../../src/view/arena/litter';
import { laneDepth } from '../../src/view/players/runway';
import { Stampede } from '../../src/view/stampede/stampede';
import { marchingSheep } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { ponyRing, wheelRing } from '../rigs/pony-ring';
import { theatre } from '../support/theatre';

async function muscle(t: TestContext, cast: 'farm' | 'staged' = 'staged') {
  const {
    pony,
    state: s,
    step,
    draw,
  } = cast === 'farm' ? ponyRing(t) : wheelRing(t);
  const art = theatre(t);
  await art.prepareCommon();
  await art.prepareStop(s.route, 0);
  const heard: FuryCue[] = [];
  const stage = { decor: new Litter().view, layout: standsLayout(320, 568) };
  const ring = {
    art,
    pony,
    stage,
    cues: {
      play: (cue: FuryCue) => {
        heard.push(cue);
      },
    },
  };
  const stampede = new Stampede(ring);
  const part = (name: string) => {
    const joint = stage.decor.getChildByLabel(name, true);
    if (!joint) throw new Error('No ' + name);
    return joint;
  };
  const until = (tick: number, side?: 'L' | 'R') => {
    while (s.step < tick) {
      const events = s.step === tick - 1 && side ? step(side) : step();
      stampede.read(ring, s, events);
    }
    draw();
    stampede.pose(ring, s, s.time);
  };
  if (cast === 'farm') s.meter.rage = 1;
  else startRampage(s, 1.65);
  stampede.read(ring, s, s.events);
  s.events.length = 0;
  t.after(() => stage.decor.destroy({ children: true }));
  return { s, pony, stage, heard, stampede, part, until };
}

void test('the second mare faces the same way at both changes of lead and her detached heel lands on the bent phone lane', async (t) => {
  const { s, pony, part, stage, until, heard } = await muscle(t);
  until(51);
  const mare = part('marrow mare');
  const teeth = part('mandible');
  const quiet = teeth.rotation;
  marchingSheep(s, s.time + 0.05, 1);
  marchingSheep(s, s.time + 1.4, 1);
  until(52, 'R');
  assert.equal(Math.sign(mare.scale.x), Math.sign(pony.view.scale.x));
  assert.equal(Math.sign(mare.scale.x), -1);
  until(60);
  const flight = s.missiles.find((m) => m.kind === 'shadow');
  if (!flight) throw new Error('no echo');
  const leg = stage.decor
    .getChildrenByLabel('unhitched hind leg', true)
    .find((v) => v.visible);
  const foot = leg?.getChildByLabel('iron heel');
  if (!foot) throw new Error('no trailing kick');
  const shoe = foot.toGlobal({ x: -47, y: 117 });
  const actual = flight.d - laneDepth(stage.layout.span, flight.d);
  assert.ok(
    Math.abs(shoe.x - actual) < 1,
    'shoe at ' + shoe.x + ' should land at ' + actual,
  );
  assert.ok(teeth.rotation < quiet - 0.15);
  marchingSheep(s, s.time + 0.03, -1);
  until(65, 'L');
  assert.equal(Math.sign(mare.scale.x), 1);
  assert.equal(Math.sign(mare.scale.x), Math.sign(pony.view.scale.x));
  assert.deepEqual(heard, ['ribs-rise']);
});

void test('the corpse wheel is bounded at six, gallops off on expiry and releases all of its borrowed faces on clear', async (t) => {
  const { s, part, stage, until, heard, stampede } = await muscle(t);
  until(36);
  for (let i = 0; i < 10; i++) marchingSheep(s, s.time + 0.04, 1);
  until(37, 'R');
  until(72);
  const riders = stage.decor.getChildrenByLabel('passenger', true);
  assert.equal(riders.filter((p) => p.visible).length, 6);
  const jaw = part('rattling jaw');
  assert.equal(jaw.alpha, 1);
  until(201);
  assert.deepEqual(heard, ['ribs-rise', 'crack-apart']);
  until(244);
  const ribs = part('marrow mare');
  assert.ok(Math.abs(ribs.x) > 68);
  assert.equal(jaw.alpha, 0);
  until(310);
  assert.equal(part('second skeleton').visible, false);
  assert.equal(riders.filter((p) => p.visible).length, 0);
  stampede.clear();
  assert.equal(part('second skeleton').visible, false);
});

void test('a crew kill from the sidelines leaves the wheel empty until a real kick wakes the second mare', async (t) => {
  const { s, stage, part, until } = await muscle(t);
  s.meter.until = 5;
  until(48);
  const riders = stage.decor.getChildrenByLabel('passenger', true);
  const victim = marchingSheep(s, s.time + 0.4, -1);
  slay(s, victim, 'gadget', 'good');
  until(60);
  assert.equal(s.meter.passenger, undefined);
  assert.equal(riders.filter((p) => p.visible).length, 0);
  const jaw = part('mandible');
  assert.ok(Math.abs(jaw.rotation) < 0.1);
  marchingSheep(s, s.time + 0.05, 1);
  until(61, 'R');
  until(99);
  assert.equal(s.meter.passenger, 'sheep');
  assert.equal(riders.filter((p) => p.visible).length, 1);
  assert.ok(jaw.rotation < -0.16);
  until(303);
  until(335);
  assert.ok(Math.abs(jaw.rotation) < 0.1);
  assert.equal(riders.filter((p) => p.visible).length, 1);
});

void test('the shadow loses both feet at liftoff and gets the shoes back toe first on the wrong sides', async (t) => {
  const { part, until } = await muscle(t);
  until(2);
  const joint = part('backwards shoes');
  const shoe = part('starboard toe');
  const heel = part('port toe');
  assert.equal(joint.visible, true);
  assert.ok(shoe.x > heel.x);
  const forward = Math.sign(shoe.scale.x);
  until(94);
  assert.equal(joint.visible, false);
  until(269);
  assert.equal(joint.visible, true);
  assert.ok(shoe.x < heel.x);
  assert.equal(Math.sign(shoe.scale.x), -forward);
  assert.ok(joint.y >= 0 && joint.y <= 20);
  until(313);
  assert.equal(part('second skeleton').visible, false);
});

void test('the early rush puts real Farm attackers in all six seats and sends them away once when Rampage ends', async (t) => {
  const { s, until, stage, heard } = await muscle(t, 'farm');
  const riders = stage.decor.getChildrenByLabel('passenger', true);
  marchingSheep(s, s.time + 0.02, 1);
  until(1, 'R');
  until(2);
  assert.equal(s.enemies.filter((e) => e.parade).length, 2);
  until(158, 'R');
  until(292);
  assert.equal(s.tally.kills, 7);
  assert.equal(riders.filter((r) => r.visible).length, 6);
  until(610);
  assert.equal(s.tally.kills, 10);
  const settled = s.tally.kills;
  until(1100);
  assert.equal(s.tally.kills, settled);
  assert.equal(s.tally.hurts, 0);
  assert.deepEqual(heard, ['ribs-rise', 'crack-apart']);
  until(1192);
  assert.equal(riders.filter((r) => r.visible).length, 0);
});
