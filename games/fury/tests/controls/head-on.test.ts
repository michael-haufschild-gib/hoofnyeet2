import test, { before, type TestContext } from 'node:test';
import { bookRoadshow } from '../../src/view/players/booking';
import assert from 'node:assert/strict';
import { marchingSheep } from '../combat/entrants';
import { fenceSeats, standsLayout } from './stand-fixture';
import { CAST_PAGES } from '../../src/view/players/directory';
import { costumePath } from '../../src/view/players/program';
import { CastView } from '../../src/view/cast';
import { Rotor } from '../../src/view/specials/rotor';
import { BlackBelt } from '../../src/view/specials/black-belt';
import { Player } from '../../src/view/players/player';
import { specialCharge } from '../../src/sim/combat/charge';
import type { Enemy } from '../../src/sim/types/types';
import { HOME_CASTS, WAKE_CASTS } from '../../src/sim/content/companies';
import { GUESTS } from '../../src/sim/gear/tourists';
import { BorrowedFace } from '../../src/view/arena/stands/borrowed-face';

before(() => bookRoadshow());

async function stage(t: TestContext, hits = 0) {
  const setup = await fenceSeats(t, hits);
  const { s, art, row } = setup;
  await art.prepareStop(s.route, 0);
  const left = marchingSheep(s, 0, -1),
    right = marchingSheep(s, 0, 1);
  function launch(e: Enemy) {
    const player = new Player(e.actor, art);
    player.flail(0);
    player.view.scale.set(-e.side * player.facing, 1);
    const caught = row.carry(e.uid, {
      x: e.side * 125,
      y: -49,
      texture: art.actor(e.actor),
      width: 96,
      height: 100,
      flip: 1,
      blood: 0xb90009,
      player,
    });
    if (!caught) player.view.destroy();
    assert.equal(caught, true);
    return player.view;
  }
  return { ...setup, left, right, launch };
}

void test('a two-sided Scissor Kick sends the two original victims up together and returns the pig with the sheep’s head', async (t) => {
  const {
    s,
    board,
    play,
    until,
    stage: arena,
    left,
    right,
    launch,
  } = await stage(t);
  right.actor = 'palePig';
  s.tape.push(-1, 1);
  const events = play('L', 'R');
  assert.deepEqual(
    events.filter((e) => e.type === 'trick').map((e) => e.id),
    ['scissor'],
  );
  assert.equal(specialCharge(s), 2);
  until(7);
  const west = launch(left),
    east = launch(right);
  until(8);
  assert.equal(west.x, -125);
  assert.equal(east.y, -49);
  until(24);
  assert.ok(east.x > 125 && west.x < -125);
  until(48);
  assert.ok(Math.abs(east.x - west.x) < 62);
  assert.ok(east.y < -182 && west.y < -182);
  arena.layout = standsLayout(844, 390);
  until(72);
  const free = arena.fx.getChildByLabel('head-on', true);
  assert.equal(free?.getChildByLabel('head of palePig', true)?.visible, true);
  assert.equal(west.getChildByLabel('head of palePig', true), null);
  until(110);
  assert.equal(west.getChildByLabel('head of palePig', true)?.visible, true);
  assert.equal(east.getChildByLabel('head of sheep', true)?.visible, true);
  until(194);
  assert.equal(arena.fx.getChildByLabel('head-on', true), null);
  assert.equal(west.label, 'returned');
  assert.equal(east.label, 'returned');
  assert.equal(board().length, 0);
  assert.equal(s.tally.hits, 2);
});

void test('a pair of sheep kicked with the bank full tumble past the wings without leaving walking bodies behind', async (t) => {
  const {
    play,
    until,
    stage: arena,
    left,
    right,
    launch,
    s,
  } = await stage(t, 5);
  arena.layout = standsLayout(320, 568);
  play('R', 'L');
  until(7);
  const a = launch(left),
    b = launch(right);
  until(95);
  assert.equal(a.getChildrenByLabel('head of sheep', true).length, 1);
  assert.equal(b.getChildrenByLabel('head of sheep', true).length, 1);
  assert.equal(
    a.getChildrenByLabel('loose eye', true).length +
      b.getChildrenByLabel('loose eye', true).length,
    1,
  );
  until(176);
  assert.equal(a.destroyed, true);
  assert.equal(b.destroyed, true);
  assert.equal(specialCharge(s), 5);
});

void test('a tank that stays standing cannot steal the flight of the next tick’s kill', async (t) => {
  const { play, art, row, left, right, s, stage: arena } = await stage(t);
  right.kind = 'tank';
  right.hp = 4;
  right.maxHp = 4;
  const deaths = play('L', 'R');
  assert.equal(deaths.filter((e) => e.type === 'kill').length, 1);
  const body = {
    x: 115,
    y: -46,
    texture: art.actor('sheep'),
    width: 96,
    height: 101,
    flip: 1,
    blood: 0x993333,
  };
  assert.equal(row.carry(left.uid, body), false);
  const next = marchingSheep(s, s.time, 1);
  play('R');
  assert.equal(row.carry(next.uid, body), false);
  assert.equal(arena.fx.getChildByLabel('head-on', true), null);
});

void test('a Scissor blast that beats the second hoof leaves the original finisher alone', async (t) => {
  const { s, play, stage: arena } = await stage(t);
  s.tape.push(-1, 1, -1);
  const events = play('R', 'L');
  assert.deepEqual(
    events.filter((e) => e.type === 'kill').map((e) => e.cause),
    ['kick', 'trick'],
  );
  assert.equal(arena.fx.getChildByLabel('head-on', true), null);
});

void test('the last free seat keeps one swapped head for a later attack while both actors finish their flight', async (t) => {
  const {
    left,
    right,
    launch,
    play,
    until,
    s,
    stage: arena,
  } = await stage(t, 4);
  right.actor = 'palePig';
  play('L', 'R');
  until(7);
  const a = launch(left),
    b = launch(right);
  until(132);
  assert.equal(a.parent?.label, 'head-on');
  assert.equal(b.destroyed, false);
  until(175);
  assert.equal(a.label, 'returned');
  assert.equal(b.destroyed, true);
  assert.equal(a.getChildByLabel('head of palePig', true)?.destroyed, false);
  assert.equal(s.tally.hits, 6);
  assert.equal(specialCharge(s), 5);
  assert.equal(arena.fx.getChildByLabel('head-on', true), null);
});

void test('spending the last two charges midair lets both bodies spin off beyond the spectators', async (t) => {
  const {
    left,
    right,
    launch,
    play,
    until,
    s,
    board,
    stage: arena,
  } = await stage(t, 3);
  play('R', 'L');
  until(7);
  const a = launch(left),
    b = launch(right);
  until(60);
  marchingSheep(s, s.time + 0.1, 1);
  play('S');
  assert.equal(s.meter.special?.id, 'quake');
  until(188);
  assert.equal(specialCharge(s), 0);
  assert.equal(a.destroyed, true);
  assert.equal(b.destroyed, true);
  assert.equal(
    board().filter((p) => p.getChildByLabel('returned', true)).length,
    0,
  );
  assert.equal(arena.fx.getChildByLabel('head-on', true), null);
});

void test('the impact clock finishes the pair through death once and Again removes both foreign heads', async (t) => {
  const {
    left,
    right,
    launch,
    play,
    until,
    s,
    stage: arena,
    row,
    art,
  } = await stage(t);
  const cast = new CastView(arena.decor, arena.fx, art);
  const rotor = new Rotor(arena, art),
    belt = new BlackBelt(arena, art);
  play('L', 'R');
  until(7);
  const a = launch(left),
    b = launch(right);
  until(12);
  cast.update(s, s.time, 0, arena.layout.span);
  s.phase = 'dead';
  const frozen = s.time;
  const strikes = [];
  for (let frame = 0; frame < 22; frame++) {
    cast.update(s, s.time, 0.082, arena.layout.span);
    const y = row.pose(cast.impactClock, rotor, belt);
    if (y) strikes.push(y);
  }
  assert.equal(s.time, frozen);
  assert.equal(strikes.length, 1);
  assert.ok((strikes[0] ?? 0) < -190);
  assert.equal(arena.fx.getChildByLabel('head-on', true), null);
  assert.equal(a.label, 'returned');
  assert.equal(b.label, 'returned');
  row.arrive(s);
  assert.equal(a.destroyed, true);
  assert.equal(b.destroyed, true);
  assert.equal(arena.back.getChildByLabel('head of sheep', true), null);
  cast.clear();
});

void test('a world change during a head swap clears the guests and both detached faces', async (t) => {
  const {
    play,
    until,
    stage: arena,
    left,
    right,
    launch,
    row,
    s,
  } = await stage(t);
  play('R', 'L');
  until(7);
  const a = launch(right),
    b = launch(left);
  until(65);
  const hats = arena.fx.getChildrenByLabel('head of sheep', true);
  assert.equal(hats.length, 2);
  row.arrive(s);
  assert.equal(a.destroyed, true);
  assert.equal(b.destroyed, true);
  assert.equal(hats.filter((h) => h.destroyed).length, 2);
  assert.equal(arena.fx.getChildByLabel('head-on', true), null);
});

void test('every running or walking regular has detachable features on its live rig', async (t) => {
  const { art } = await stage(t);
  const entrants = new Set([
    ...HOME_CASTS.flatMap(({ cast }) => [...cast.grunt, ...cast.runner]),
    ...Object.values(WAKE_CASTS).flat(),
    ...Object.values(GUESTS).flat(),
  ]);
  await Promise.all(CAST_PAGES.map(([page]) => art.load(costumePath(page))));
  const blank = [];
  for (const id of entrants) {
    const rig = new Player(id, art);
    rig.flail(0.4);
    const face = new BorrowedFace(art, id, rig, false);
    const point = face.mark();
    if (
      !face.view.children[0]?.children.length ||
      !Number.isFinite(point.x + point.y)
    )
      blank.push(id);
    face.view.destroy({ children: true });
    rig.view.destroy();
  }
  assert.deepEqual(blank, []);
  assert.equal(entrants.size, 166);
});
