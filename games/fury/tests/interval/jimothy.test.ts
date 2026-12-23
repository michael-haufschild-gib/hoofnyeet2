import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { Player } from '../../src/view/players/player';
import { fenceSeats, standsLayout } from '../controls/stand-fixture';
import { marchingSheep } from '../combat/entrants';
import { isPaintedSprite } from '../support/theatre';

void test('Dung Fu carries both actual attackers round the banked phone lane and peels them into a flat carpet', async (t) => {
  const { row, s, art, play, stage, until, heard } = await fenceSeats(t, 20, 1);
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
  const brushes = stage.decor.getChildrenByLabel('bottlebrush', true);
  const feet = stage.decor.getChildrenByLabel('pedal', true);
  assert.equal(brushes.length, 2);
  for (let tick = 51; tick <= 67; tick++) {
    until(tick);
    assert.ok(noses.every((nose) => Math.abs(nose.scale.x) >= 0.24));
    assert.ok(brushes.every((tail) => Math.abs(tail.scale.x) >= 0.25));
    assert.ok(feet.filter((paw) => Math.abs(paw.scale.x) > 0.2).length >= 4);
  }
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

void test('the corn handles spin in the fighters’ hands and both expressions keep the same eyeline', async (t) => {
  const { s, art, play, stage, until } = await fenceSeats(t, 20, 1);
  await art.prepareStop(s.route, 0);
  play('S');
  const twins = stage.decor.getChildrenByLabel('sensei', true);
  assert.equal(twins.length, 2);
  const faces = new Set<'grit' | 'kiai'>();
  for (let tick = 3; tick <= 43; tick++) {
    until(tick);
    for (const fighter of twins) {
      const palm = fighter.getChildByLabel('grip', true);
      const handle = fighter.getChildByLabel('handle', true);
      const rest = fighter.getChildByLabel('grit', true);
      const shout = fighter.getChildByLabel('kiai', true);
      if (!isPaintedSprite(palm) || !isPaintedSprite(handle) || !rest || !shout)
        throw new Error('Incomplete fighter');
      const knot = handle.toGlobal({
        x: 62 - 144 * handle.anchor.x,
        y: 112 - 144 * handle.anchor.y,
      });
      const at = palm.toLocal(knot);
      const gaze = rest.toLocal(shout.getGlobalPosition());
      assert.ok(
        Math.hypot(
          at.x + 144 * palm.anchor.x - 93,
          at.y + 144 * palm.anchor.y - 68,
        ) < 0.001,
      );
      assert.ok(Math.hypot(gaze.x, gaze.y) < 0.001);
      faces.add(rest.visible ? 'grit' : 'kiai');
    }
  }
  assert.equal(faces.size, 2);
});

void test('a new realm releases a mid-turn Dung Fu rig before the reused uid can take another seat', async (t) => {
  const { row, s, art, play, until, heard } = await fenceSeats(t, 20, 1);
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
  row.arrive(s);
  assert.equal(player.view.destroyed, true);
  assert.equal(row.carry(e.uid, skin), false);
  until(146);
  assert.deepEqual(heard, ['skedaddle']);
});
