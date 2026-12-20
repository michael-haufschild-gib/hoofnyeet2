import assert from 'node:assert/strict';
import test from 'node:test';
import { stepMissiles } from '../../src/sim/combat/missiles';
import { placeEnemy } from '../../src/sim/combat/paths';
import { HAY_FLIGHT, stepSuper, unleash } from '../../src/sim/combat/supers';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { marchingSheep } from '../combat/entrants';
import { weaponStage } from '../support/weapon-stage';

void test('the travelling combine turns the wheel, tilts the feed tray and squeezes an actual sheep between its four rolls', async (t) => {
  const { show, actors, feed, cues } = await weaponStage(t);
  show.fire('chipper', -1);
  const sheep = feed(0.15, -1);
  const wheel = actors.getChildByLabel('wheel', true);
  const rollers = actors.getChildrenByLabel('grinder', true);
  if (!wheel) throw new Error('Combine wheel missing');
  assert.equal(rollers.length, 4);
  const head = actors.getChildByLabel('temper', true);
  const nip = actors.getChildByLabel('mill', true);
  if (!nip || !head) throw new Error('Mouth missing');
  show.update(0.103);
  const face = head.rotation;
  const jaw = nip.y;
  const above = rollers[0]?.y;
  const roll = wheel.rotation;
  const size = Math.abs(sheep.view.scale.x);
  show.update(0.089);
  assert.ok(Math.abs(head.rotation - face) > 0.012);
  assert.ok(Math.abs(jaw - nip.y) > 0.7);
  assert.ok(Math.abs((rollers[0]?.y ?? 0) - (above ?? 0)) > 1);
  assert.ok(Math.abs(wheel.rotation - roll) > 0.2);
  assert.ok(Math.abs(sheep.view.scale.x) < size * 0.63);
  show.update(0.012);
  assert.equal(sheep.view.destroyed, true);
  assert.deepEqual(cues, ['chipper', 'chipper-land', 'chipper-squish']);
  show.update(2.7);
  assert.equal(actors.getChildByLabel('mill', true), null);
});

void test('a Rubber Bones sheep leaves the actual chute, hits one attacker, peeks out and retreats into the bloody bale', async (t) => {
  const { show, actors, feed, cues } = await weaponStage(t, 320, 568);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  s.grid.beat = 0.25;
  s.grid.zero = 0;
  s.mods.rubber = true;
  const meal = marchingSheep(s, 0.32, 1);
  const guest = marchingSheep(s, 1.63, -1);
  unleash(s, 1);
  show.fire('chipper', 1);
  const first = feed(0.32);
  const rollAt = s.missiles[0]?.rollAt;
  if (!rollAt) throw new Error('No departure time');
  const struck: number[] = [];
  let impact = 0;
  const until = (age: number) => {
    while (s.time < age) {
      s.events.length = 0;
      s.time = ++s.step * STEP;
      for (const e of s.enemies) placeEnemy(e, s.time);
      stepSuper(s);
      stepMissiles(s);
      for (const ev of s.events)
        if (ev.type === 'bowled' && show.crush(s, ev)) {
          impact = s.time;
          struck.push(ev.source, ev.uid);
        }
      show.update(STEP, s);
    }
  };
  until(rollAt - HAY_FLIGHT - 0.014);
  const bale = actors.getChildByLabel('bloody bounce', true);
  const rider = actors.getChildByLabel('second thoughts', true);
  if (!bale || !rider) throw new Error('Missing hay');
  assert.equal(bale.visible, false);
  until(rollAt - HAY_FLIGHT);
  assert.equal(bale.visible, true);
  const origin = bale.x;
  assert.ok(origin > 40);
  assert.ok(bale.y < -100);
  until(rollAt - HAY_FLIGHT * 0.55);
  assert.equal(first.view.parent, rider);
  assert.ok(bale.y < -174);
  assert.ok(bale.x < origin);
  until(rollAt + 0.013);
  assert.ok(bale.x < 0);
  until(1.08);
  assert.deepEqual(struck, [meal.uid, guest.uid]);
  assert.equal(rider.visible, true);
  assert.ok(bale.x < -45);
  assert.ok(rider.y < -16);
  const peek = rider.y;
  until(impact + 0.66);
  assert.ok(rider.y > peek + 8);
  until(1.68);
  assert.equal(first.view.destroyed, true);
  assert.equal(actors.getChildByLabel('bloody bounce', true), null);
  assert.equal(cues.filter((c) => c === 'tumbleweed').length, 1);
  assert.equal(cues.filter((c) => c === 'hay-sneeze').length, 1);
});

for (const side of [-1, 1] as const)
  void test(`the AUTO woodchipper on side ${side} bites through a sheep between both rows of teeth on a compact phone`, async (t) => {
    const { show, actors, feed, cues } = await weaponStage(t, 320, 568);
    show.fire('chipper', side);
    const sheep = feed(0.15, side);
    const mill = actors.getChildByLabel('mill', true);
    if (!mill) throw new Error('Mill missing');
    show.update(0.103);
    show.update(0.089);
    const { x, y } = mill.toLocal({ x: 0, y: 0 }, sheep.view);
    const teeth = mill.getChildrenByLabel('grinder').map((tooth) => tooth.y);
    assert.equal(teeth.length, 4);
    assert.ok(
      Math.hypot(x + 72, y - 5) < 8,
      'Sheep missed the rollers at ' + x + ', ' + y,
    );
    assert.ok(y > Math.max(...teeth.slice(0, 2)));
    assert.ok(y < Math.min(...teeth.slice(2)));
    show.update(0.012);
    assert.equal(sheep.view.destroyed, true);
    assert.deepEqual(cues, ['chipper', 'chipper-land', 'chipper-squish']);
  });
