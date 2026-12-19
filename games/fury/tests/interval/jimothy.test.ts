import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { Player } from '../../src/view/players/player';
import { fenceSeats, standsLayout } from '../controls/stand-fixture';
import { marchingSheep } from '../combat/entrants';

void test('Dung Fu carries both actual attackers round the banked phone lane and peels them into a flat carpet', async (t) => {
  const { row, s, art, play, stage, until, heard } = await fenceSeats(t, 5, 1);
  stage.layout = standsLayout(320, 640);
  await art.prepareStop(s.route, 0);
  const a = marchingSheep(s, 0, 1);
  const b = marchingSheep(s, 0, -1);
  play('S');
  const wheels = stage.decor.getChildrenByLabel('fur wheel', true);
  const noses = stage.decor.getChildrenByLabel('road rage', true);
  assert.equal(wheels.length, 2);
  assert.equal(stage.decor.getChildrenByLabel('pedal', true).length, 8);
  assert.deepEqual(heard, ['skedaddle']);
  until(7);
  const players = [a, b].map((e) => {
    const player = new Player('sheep', art);
    const held = row.carry(e.uid, {
      x: e.side * 94,
      y: -60,
      width: 91,
      height: 98,
      flip: e.side,
      texture: art.actor('sheep'),
      blood: 0xff0000,
      player,
    });
    assert.equal(held, true);
    assert.equal(player.view.parent?.label, 'tread');
    return player;
  });
  until(47);
  assert.ok(wheels.every((wheel) => wheel.rotation > 3));
  assert.ok(noses.every((nose) => nose.x > 20));
  const [positive, negative] = players;
  if (!positive || !negative) throw new Error('expected two riders');
  assert.ok(positive.view.x > 110 && negative.view.x < -110);
  assert.equal(positive.view.rotation, -negative.view.rotation);
  assert.ok(positive.view.rotation > 1);
  until(70);
  assert.ok(noses.every((nose) => nose.x < -20));
  until(103);
  assert.deepEqual(heard, ['skedaddle', 'carpet']);
  assert.ok(
    players.every((p) => p.view.scale.x > 1.6 && p.view.scale.y < 0.36),
  );
  assert.ok(players.every((p) => p.view.rotation === 0 && p.view.y > -25));
  until(1 + SPECIAL_TICKS.dung);
  assert.deepEqual(
    players.map((p) => p.view.destroyed),
    [true, true],
  );
  assert.equal(s.tally.lastSpecial?.uses, 2);
});

void test('a new realm releases a mid-turn Dung Fu rig before the reused uid can take another seat', async (t) => {
  const { row, s, art, play, until, heard } = await fenceSeats(t, 5, 1);
  await art.prepareStop(s.route, 0);
  const e = marchingSheep(s, 0, 1);
  play('S');
  until(21);
  const player = new Player('sheep', art);
  const skin = {
    x: 90,
    y: -50,
    width: 90,
    height: 95,
    flip: 1,
    blood: 0xf,
    texture: art.actor('sheep'),
    player,
  };
  assert.equal(row.carry(e.uid, skin), true);
  until(43);
  row.arrive(s, 'farm');
  assert.equal(player.view.destroyed, true);
  assert.equal(row.carry(e.uid, skin), false);
  until(146);
  assert.deepEqual(heard, ['skedaddle']);
});
