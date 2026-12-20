import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { STEP, STRIKE } from '../../src/sim/tuning';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { shootsHoops } from '../../src/view/halftime/hogball';
import { costumePath, stopArt } from '../../src/view/players/program';
import { marchingSheep } from '../combat/entrants';
import { halftimeRail } from './rail';

void test('the rail page stays out of Farm and Candy and only every third lead bank gets basketball stripes', () => {
  const route = standardRoute();
  const page = costumePath('halftime');
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((stop) => stopArt(route, stop).has(page)),
    [false, false, true, true, true],
  );
  assert.deepEqual(
    [1, 3, 5, 7, 9, 11].map((stop) => shootsHoops(stop, 'piggy')),
    [false, true, false, false, true, false],
  );
  assert.equal(shootsHoops(9, 'biggles'), false);
  assert.equal(shootsHoops(9, 'brunnhilde'), false);
});

async function crossover(t: TestContext) {
  const rail = await halftimeRail(t, 9);
  const { art, s, stage, play, advance } = rail;
  const layer = new Litter().view;
  const shadows = new Litter().view;
  const cast = new CastView(layer, shadows, art);
  t.after(() => {
    cast.clear();
    layer.destroy({ children: true });
    shadows.destroy({ children: true });
  });
  const pig = marchingSheep(s, 0, 1);
  pig.kind = 'pinata';
  pig.actor = 'piggy';
  pig.flips = 1;
  cast.enter(s, pig.uid, stage.layout.span);
  const marks = play('R');
  assert.equal(marks.find((e) => e.type === 'flip')?.coins, 3);
  const rim = stage.decor.getChildByLabel('pigpen arena');
  if (!rim) throw new Error('Missing basket');
  assert.ok(rim.x < -STRIKE && -rim.x + 72 < stage.layout.span);
  if (pig.path.type !== 'arc') throw new Error('Bank stayed grounded');
  const ticks = pig.path.span / STEP;
  assert.equal(ticks, 50);
  const ascent = Math.floor(ticks / 2);
  advance(ascent);
  cast.update(s, s.time, STEP, stage.layout.span);
  const peak = cast.where(pig.uid);
  if (!peak) throw new Error('Lost the airborne bank');
  assert.ok(Math.abs(peak.x) < 7);
  assert.ok(peak.y < -275);
  advance(ticks - ascent);
  assert.equal(s.step, 51);
  assert.equal(pig.path.type, 'march');
  cast.update(s, s.time, STEP, stage.layout.span);
  assert.equal(cast.where(pig.uid)?.x, -STRIKE);
  return { ...rail, cast, pig, rim };
}

void test('the caught bank clears the front of its rim, falls behind the net and pays once at the broken board', async (t) => {
  const { s, cast, pig, play, show, rim, sounds } = await crossover(t);
  const { uid } = pig;
  const first = play('L');
  assert.equal(first.find((ev) => ev.type === 'kill')?.uid, uid);
  assert.equal(s.tally.coins, 13);
  const actor = cast.release(uid);
  if (!actor) throw new Error('Missing dunk');
  const payments: number[][] = [];
  const pay = (x: number, y: number) => payments.push([x, y]);
  assert.equal(show.dunk(uid + 1, actor, pay), false);
  assert.equal(show.dunk(uid, actor, pay), true);
  const net = rim.getChildByLabel('swish', true);
  if (!net) throw new Error('Missing net');
  const z = () => net.parent?.children.at(-1);
  show.pose(s.time);
  assert.equal(z(), actor.view);
  show.pose(s.time + 0.15);
  assert.ok(actor.view.y < -90);
  show.pose(s.time + 0.29);
  assert.deepEqual(sounds, ['huss', 'huss']);
  assert.equal(z(), net);
  assert.equal(payments.length, 0);
  assert.equal(rim.getChildByLabel('backboard', true)?.visible, true);
  show.pose(s.time + 0.328);
  assert.deepEqual(sounds, ['huss', 'huss', 'backboard']);
  assert.equal(rim.getChildByLabel('backboard', true)?.visible, false);
  assert.equal(
    rim.getChildrenByLabel('backboard shard', true).filter((p) => p.visible)
      .length,
    6,
  );
  show.pose(s.time + 0.328);
  show.pose(s.time + 0.844);
  assert.deepEqual(payments, [[rim.x, -160]]);
  assert.equal(s.tally.coins, 13);
  show.pose(s.time + 0.887);
  assert.equal(rim.destroyed, true);
  assert.equal(actor.view.destroyed, true);
});

void test('a dropped final toss retracts its hoop without awarding the last ten coins', async (t) => {
  const { s, advance, rim } = await crossover(t);
  advance(70);
  assert.equal(rim.destroyed, true);
  assert.equal(s.tally.coins, 3);
  assert.equal(s.tally.hurts, 0);
});
