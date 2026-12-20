import assert from 'node:assert/strict';
import test from 'node:test';
import { specialCharge } from '../../src/sim/combat/charge';
import { GUARD_TICKS, SPECIAL_TICKS } from '../../src/sim/combat/special';
import type { Corpse } from '../../src/view/players/fall';
import { Player } from '../../src/view/players/player';
import { marchingSheep } from '../combat/entrants';
import { letteringCanvas } from '../support/lettering';
import { fenceSeats } from './stand-fixture';

void test('a full charge enters the next world without extra seats or loose planks in front of spectators', async (t) => {
  const { stage, row, s, until, board, crowd } = await fenceSeats(t, 20);
  until(136);
  assert.equal(specialCharge(s), 20);
  assert.equal(stage.back.getChildrenByLabel('picket', true).length, 0);
  assert.equal(board().length, 0);
  crowd.setRealm('office');
  row.arrive(s);
  until(272);
  assert.equal(board().length, 0);
  assert.equal(stage.back.getChildrenByLabel('picket', true).length, 0);
});

void test('Assquake and a crowd wave leave both lengths of the fence planted and joined through every frame', async (t) => {
  letteringCanvas(t);
  const { s, art, crowd, play } = await fenceSeats(t, 20);
  marchingSheep(s, 0, -1);
  marchingSheep(s, 0, 1);
  play('S');
  const rail = art.rail('farm');
  for (let tick = 1; tick < 178; tick++) {
    if (tick === 113) crowd.cheer(0);
    play();
    crowd.update({
      time: s.time,
      dt: 1 / 120,
      half: 480,
      edge: 420,
      scroll: 0,
      phase: 0,
    });
    const rails = crowd.view.children
      .flatMap((part) => part.children)
      .filter(
        (tile) => 'texture' in tile && tile.texture === rail && tile.visible,
      );
    const [a, b] = rails;
    if (!a || !b) throw new Error('Fence went missing');
    assert.equal(a.parent?.y, 0);
    assert.deepEqual([a.x, b.x], [-1024, 0]);
    assert.ok(Math.abs(a.y + a.width * Math.sin(a.skew.y) - b.y) < 0.01);
    assert.ok(Math.abs(b.y + 59) < 7);
  }
  assert.equal(s.tally.lastSpecial?.atHit, 20);
});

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

void test('two landed hooves in a pack of six bank two clean hits without putting bodies in front of the audience', async (t) => {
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
  assert.equal(board().length, 0);
  assert.equal(specialCharge(s), 2);
});

void test('a second hit keeps the original sheep offstage and the new stop releases its rig', async (t) => {
  const { s, row, play, board, until, art, stage } = await fenceSeats(t, 0);
  const sheep = marchingSheep(s, 0.13, 1);
  play('R');
  const rig = new Player('sheep', art);
  const body = falling(rig);
  body.sprite.position.set(340, -100);
  row.follow(sheep.uid, body);
  until(24);
  assert.equal(body.sprite.parent, null);
  body.catch?.(body);
  until(67);
  assert.equal(rig.view.label, 'returned');
  assert.equal(stage.back.getChildByLabel('returned', true), null);
  assert.equal(stage.fx.getChildByLabel('returned', true), null);
  marchingSheep(s, s.time + 0.13, 1);
  play('R');
  until(136);
  assert.equal(board().length, 0);
  row.arrive(s);
  assert.equal(rig.view.destroyed, true);
  until(264);
  assert.equal(board().length, 0);
  assert.equal(specialCharge(s), 2);
});

void test('a forgiven GOOD tap after losing a heart carries no passenger without a strike', async (t) => {
  const { s, play, board } = await fenceSeats(t, 19);
  marchingSheep(s, s.time - 0.26, 1);
  play();
  assert.equal(s.tally.hurts, 1);
  const cues = play('R', 'S');
  assert.deepEqual(
    cues.find((e) => e.type === 'kick'),
    { type: 'kick', side: 1, d: 0, y: 0, grade: 'good' },
  );
  assert.equal(specialCharge(s), 19);
  assert.equal(board().length, 0);
});

void test('a tank an egg and a live bank earn charge without spawning scenery', async (t) => {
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
  assert.equal(board().length, 0);
});

void test('SPECIAL pressed between both hooves reserves the first twenty and leaves the right kick for next time', async (t) => {
  const { s, play, board, until } = await fenceSeats(t, 19);
  until(121);
  marchingSheep(s, s.time + 0.15, -1);
  marchingSheep(s, s.time + 0.15, 1);
  marchingSheep(s, s.time + 0.8, 1).hard = true;
  play('L', 'S', 'R');
  assert.equal(s.meter.special?.atHit, 20);
  assert.equal(specialCharge(s), 1);
  until(321);
  assert.equal(s.tally.lastSpecial?.atHit, 20);
  assert.equal(specialCharge(s), 1);
  assert.equal(board().length, 0);
});

void test('one trailing save drops all five on the attacker and subsequent saves leave the fresh ticket alone', async (t) => {
  const { s, play, board, out, until } = await fenceSeats(t, 20, 1);
  play('S');
  until(1 + SPECIAL_TICKS.dung);
  marchingSheep(s, s.time, -1);
  play('L');
  assert.equal(board().length, 0);
  for (let i = 0; i < 3; i++) {
    marchingSheep(s, s.time - 0.26, 1);
    play();
    assert.equal(out().length, 5);
    assert.equal(board().length, 0);
  }
  until(1 + SPECIAL_TICKS.dung + 40);
  assert.ok(out().every((p) => p.x > 0));
  assert.equal(s.tally.lastSpecial?.uses, 2);
  until(289);
  assert.equal(out().length, 0);
  assert.equal(board().length, 0);
});

void test('a completely dry special comes back on the silent expiry tick with room kept for the new kick', async (t) => {
  const { s, play, board, out, until } = await fenceSeats(t, 20);
  play('S');
  until(1 + SPECIAL_TICKS.quake);
  marchingSheep(s, s.time, 1);
  play('R');
  const tick = 1 + SPECIAL_TICKS.quake + GUARD_TICKS;
  until(tick - 1);
  assert.equal(board().length, 0);
  assert.equal(specialCharge(s), 1);
  play();
  assert.equal(specialCharge(s), 20);
  assert.equal(board().length, 0);
  assert.equal(out().length, 0);
  assert.equal(s.tally.lastSpecial, undefined);
  until(tick + 55);
  assert.equal(specialCharge(s), 20);
  assert.equal(board().length, 0);
});

void test('Meat Copter sends two bodies in opposite directions on two taps and sheds the other three at wind down', async (t) => {
  const { s, play, board, out, until, stage } = await fenceSeats(t, 20, 2);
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
  const { s, play, out, board, until, stage, art } = await fenceSeats(t, 20, 1);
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
  assert.equal(board().length, 0);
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
