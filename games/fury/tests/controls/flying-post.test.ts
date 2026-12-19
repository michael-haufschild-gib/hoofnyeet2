import test from 'node:test';
import assert from 'node:assert/strict';
import { marchingSheep } from '../combat/entrants';
import { fenceSeats, standsLayout } from './stand-fixture';
import { laneDepth } from '../../src/view/players/runway';
import { Player } from '../../src/view/players/player';
import { wardrobe } from '../../src/view/players/pages';
import type { Remains } from '../../src/view/players/fall';

void test('a real sheep and two fresh victims travel together down the bent phone lane and retire without occupying the next bank', async (t) => {
  const { s, art, stage, row, play } = await fenceSeats(t, 5);
  stage.layout = standsLayout(320, 760);
  await art.prepareStop(s.route, 0);
  const head = marchingSheep(s, 0, 1);
  const one = marchingSheep(s, 0.76, 1);
  const two = marchingSheep(s, 1.18, 1);

  const events = play('S');
  const put = (uid: number) => {
    const remains: Remains = {
      x: 95,
      y: -60,
      texture: art.actor('sheep'),
      width: 91,
      height: 98,
      flip: 1,
      blood: 0xff0000,
      player: new Player('sheep', wardrobe(art, 'sheep')),
    };
    assert.equal(row.carry(uid, remains), true);
    return remains.player?.view;
  };
  for (let i = 0; i < 6; i++) events.push(...play());
  const rail = stage.fx.getChildByLabel('runaway plank', true);
  if (!rail) throw new Error('Physical plank never launched');
  const first = put(head.uid);
  for (let i = 0; i < 7; i++) events.push(...play());
  const body = s.missiles.find((m) => m.uid === head.uid);
  if (!body) throw new Error('lost drive');
  assert.ok(
    Math.abs(rail.x - body.d + laneDepth(stage.layout.span, body.d)) < 0.01,
  );
  for (let i = 0; i < 12; i++) events.push(...play());
  assert.deepEqual(
    events.flatMap((e) =>
      e.type === 'bowled' ? [[e.source, e.uid, e.chain]] : [],
    ),
    [
      [head.uid, one.uid, 2],
      [head.uid, two.uid, 3],
    ],
  );
  const second = put(one.uid),
    third = put(two.uid);
  for (let i = 0; i < 8; i++) play();
  assert.equal(first?.parent, rail.parent);
  assert.equal(second?.parent, first?.parent);
  assert.equal(third?.parent, first?.parent);
  assert.notEqual(first?.rotation, second?.rotation);
  for (let i = 0; i < 87; i++) play();
  assert.equal(first?.destroyed, true);
  assert.equal(third?.destroyed, true);
  assert.equal(rail.visible, false);
  assert.equal(s.tally.hits, 5);
});

void test('a fresh world releases the cast in flight on the right and retires the post on the left even through a held frame', async (t) => {
  const { s, art, stage, row, play } = await fenceSeats(t, 5);
  stage.layout = standsLayout(1300, 760);
  await art.prepareStop(s.route, 0);
  const e = marchingSheep(s, 0, 1);
  marchingSheep(s, 0, -1);

  play('S');
  const sprite = new Player('sheep', wardrobe(art, 'sheep'));
  const body: Remains = {
    x: 92,
    y: -65,
    texture: art.actor('sheep'),
    width: 102,
    height: 96,
    flip: -1,
    blood: 0x400010,
    player: sprite,
  };
  assert.equal(row.carry(e.uid + 9, body), false);
  assert.equal(row.carry(e.uid, body), true);
  const rails = stage.fx.getChildrenByLabel('runaway plank', true);
  assert.deepEqual(
    rails.map((r) => r.visible),
    [true, true],
  );
  row.arrive(s, 'candy');
  assert.deepEqual(
    rails.map((r) => r.visible),
    [false, false],
  );
  assert.equal(sprite.view.destroyed, true);
});
