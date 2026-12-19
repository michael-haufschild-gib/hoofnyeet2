import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCharge } from '../../src/sim/combat/charge';
import { GUARD_TICKS, SPECIAL_TICKS } from '../../src/sim/combat/special';
import { RailJoint } from '../../src/view/arena/stands/seating';
import type { Corpse } from '../../src/view/players/fall';
import { wardrobe } from '../../src/view/players/pages';
import { Player } from '../../src/view/players/player';

import { marchingSheep } from '../combat/entrants';
import { fenceSeats, standsLayout } from './stand-fixture';
function falling(player: Player): Corpse {
  return {
    sprite: player.view,
    player,
    exit: 'fling',
    margin: 83,
    angle: 0,
    flung: null,
    vx: 900,
    vy: -109,
    spin: 18,
    hold: 0,
    age: 0.3,
    blood: 0xbb0055,
    base: 1,
  };
}

function oneOnEachRail(row: readonly { x: number }[]) {
  assert.deepEqual(
    row.map((p) => Math.sign(p.x)).sort((a, b) => a - b),
    [-1, 1],
  );
}

void test('two landed hooves in a pack of six lodge one rider on each side and a whiff keeps both', async (t) => {
  const { s, play, board, until } = await fenceSeats(t, 0);
  s.meter.until = 0.3;
  for (let i = 0; i < 3; i++) {
    marchingSheep(s, i * 0.03, -1);
    marchingSheep(s, i * 0.03, 1);
  }
  play('L', 'R');
  assert.equal(s.tally.kills, 6);
  assert.equal(specialCharge(s), 2);
  until(57);
  play('R');
  assert.equal(s.tally.whiffs, 1);
  oneOnEachRail(board());
});

void test('a second hit on the same side moves the original sheep outwards and the new stop releases its rig', async (t) => {
  const { s, row, play, board, until, art } = await fenceSeats(t, 0);
  const sheep = marchingSheep(s, 0.13, 1);
  play('R');
  const rig = new Player('sheep', wardrobe(art, 'sheep'));
  const body = falling(rig);
  body.sprite.position.set(340, -100);
  row.follow(sheep.uid, body);
  until(24);
  assert.equal(body.sprite.parent, null);
  body.catch?.(body);
  until(67);
  const first = board()[0];
  if (!first) throw new Error('First rider missing');
  assert.equal(first.getChildByLabel('wedged', true), rig.view);
  const x = first.x;
  marchingSheep(s, s.time + 0.13, 1);
  play('R');
  until(136);
  assert.ok(first.x > x + 35);
  assert.equal(board().length, 2);
  row.arrive(s, 'candy');
  assert.equal(rig.view.destroyed, true);
  until(264);
  oneOnEachRail(board());
});

void test('a forgiven GOOD tap after losing a heart carries no passenger without a strike', async (t) => {
  const { s, play, board } = await fenceSeats(t, 4);
  marchingSheep(s, s.time - 0.26, 1);
  play();
  assert.equal(s.tally.hurts, 1);
  const cues = play('R', 'S');
  assert.deepEqual(
    cues.find((e) => e.type === 'kick'),
    { type: 'kick', side: 1, d: 0, y: 0, grade: 'good' },
  );
  assert.equal(specialCharge(s), 4);
  assert.equal(board().length, 4);
});

void test('both posts whip off angle on the same tick then settle onto their own rungs without advancing', async (t) => {
  const { s, row, board, until } = await fenceSeats(t, 2);
  until(110);
  const before = board().map((p) => p.x);
  row.rattle(s.time, -1);
  row.rattle(s.time, 1);
  until(116);
  assert.ok(
    board().every((p, i) => Math.abs(p.x) > Math.abs(before[i] ?? 0) + 12),
  );
  until(177);
  assert.equal(specialCharge(s), 2);
  assert.deepEqual(
    board().map((p) => p.x),
    before,
  );
});

void test('a tank sheds one hubcap, the deflected shot leaves one shell and a live bank pays one coin', async (t) => {
  const { s, art, board, play, until } = await fenceSeats(t, 0);
  await art.prepareActors(['veiledEgg', 'piggy']);
  const tank = marchingSheep(s, 0.08, -1);
  tank.kind = 'tank';
  tank.hp = 4;
  tank.maxHp = 4;
  const bolt = marchingSheep(s, 0.08, 1);
  bolt.kind = 'shot';
  bolt.actor = 'veiledEgg';
  play('L', 'R');
  assert.ok(tank.hp > 0 && tank.hp < 4);
  until(34);
  const bank = marchingSheep(s, s.time + 0.1, 1);
  bank.kind = 'pinata';
  bank.actor = 'piggy';
  bank.flips = 3;
  play('R');
  assert.equal(bank.flips, 2);
  until(90);
  assert.equal(specialCharge(s), 3);
  assert.deepEqual(
    board().map(
      (p) => p.getChildByLabel('caught on the rail')?.children[0]?.label,
    ),
    ['rim', 'shell', 'coin'],
  );
});

void test('SPECIAL pressed between both hooves reserves the first five and leaves the right kick for next time', async (t) => {
  const { s, play, board, until } = await fenceSeats(t, 4);
  until(121);
  marchingSheep(s, s.time + 0.15, -1);
  marchingSheep(s, s.time + 0.15, 1);
  marchingSheep(s, s.time + 0.8, 1).hard = true;
  play('L', 'S', 'R');
  assert.equal(s.meter.special?.atHit, 5);
  assert.equal(specialCharge(s), 1);
  until(321);
  assert.equal(s.tally.lastSpecial?.atHit, 5);
  assert.deepEqual(
    board().map((p) => Math.sign(p.x)),
    [1],
  );
});

void test('one trailing save drops all five on the attacker and subsequent saves leave the fresh ticket alone', async (t) => {
  const { s, play, board, out, until } = await fenceSeats(t, 5, 1);
  play('S');
  until(1 + SPECIAL_TICKS.dung);
  marchingSheep(s, s.time, -1);
  play('L');
  assert.equal(board().length, 6);
  for (let i = 0; i < 3; i++) {
    marchingSheep(s, s.time - 0.26, 1);
    play();
    assert.equal(out().length, 5);
    assert.equal(board().length, 1);
  }
  until(1 + SPECIAL_TICKS.dung + 40);
  assert.ok(out().every((p) => p.x > 0));
  assert.equal(s.tally.lastSpecial?.uses, 2);
  until(289);
  assert.equal(out().length, 0);
  assert.equal(board().length, 1);
});

void test('a completely dry special comes back on the silent expiry tick with room kept for the new kick', async (t) => {
  const { s, play, board, out, until } = await fenceSeats(t, 5);
  play('S');
  until(1 + SPECIAL_TICKS.quake);
  marchingSheep(s, s.time, 1);
  play('R');
  const tick = 1 + SPECIAL_TICKS.quake + GUARD_TICKS;
  until(tick - 1);
  assert.equal(board().length, 6);
  assert.equal(specialCharge(s), 1);
  play();
  assert.equal(specialCharge(s), 5);
  assert.equal(board().length, 5);
  assert.equal(out().length, 0);
  assert.equal(s.tally.lastSpecial, undefined);
  until(tick + 55);
  assert.equal(new Set(board().map((p) => p.x + ',' + p.y)).size, 5);
});

void test('Meat Copter sends two bodies in opposite directions on two taps and sheds the other three at wind down', async (t) => {
  const { s, play, board, out, until, stage } = await fenceSeats(t, 5, 2);
  until(121);
  marchingSheep(s, s.time - 0.12, 1);
  play('S');
  until(192);
  const pedals = stage.fx.getChildByLabel('pedalling');
  assert.equal(pedals?.visible, true);
  const before = out().length + board().length;
  play('R', 'L');
  until(212);
  assert.equal(before, 5);
  assert.ok(out().some((p) => p.x > 76));
  assert.ok(out().some((p) => p.x < -76));
  until(365);
  assert.equal(pedals?.visible, false);
  assert.equal(out().length + board().length, 0);
});

void test('Dung Fu carries five screaming riders back on a single returned shot and releases the shell', async (t) => {
  const { s, play, out, board, until, stage, art } = await fenceSeats(t, 5, 1);
  await art.prepareActors(['veiledEgg']);
  s.phase = 'boss';
  const boss = marchingSheep(s, 0.5, 1);
  boss.kind = 'boss';
  boss.actor = 'diva';
  boss.hp = 8;
  boss.maxHp = 8;
  boss.path = { type: 'hold', d: 250 };
  boss.next = 10;
  boss.count = 1;
  const round = marchingSheep(s, 0.5, 1);
  round.kind = 'shot';
  round.actor = 'veiledEgg';
  round.owner = boss.uid;
  play('S');
  until(59);
  const impact = play('R');
  assert.equal(
    impact.find((e) => e.type === 'hit' && e.kind === 'boss')?.type,
    'hit',
  );
  assert.equal(boss.hp, 7);
  assert.equal(out().length, 5);
  assert.equal(board().length, 1);
  const shot = stage.fx.getChildByLabel('five screaming faces');
  if (!shot) throw new Error('Missing counter shot');
  assert.equal(shot.visible, false);
  until(136);
  assert.equal(shot.visible, true);
  const x = shot.x;
  assert.ok(out().every((p) => p.x < x && x - p.x < 150));
  until(181);
  assert.equal(shot.visible, false);
  assert.equal(out().length, 0);
});

void test('five passengers on one side stack in portrait and stretch across the wide stand with the lane clear', () => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [1680, 760],
  ] as const) {
    const layout = standsLayout(width, height);
    const spots = [];
    for (let i = 0; i < 5; i++) {
      const joint = new RailJoint();
      joint.place(layout, -1, i, 1);
      assert.ok(-joint.x - joint.size / 2 > 98);
      assert.ok(-joint.x + joint.size / 2 < layout.span);
      assert.ok(joint.y + joint.size / 2 < 0);
      spots.push(joint);
    }
    assert.equal(new Set(spots.map((j) => j.x + ',' + j.y)).size, 5);
    const columns = new Set(spots.map((j) => Math.round(-j.x / 35))).size;
    if (layout.portrait) assert.ok(columns < 5);
    if (width === 1680) assert.equal(columns, 5);
  }
});
