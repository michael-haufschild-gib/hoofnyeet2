import test, { before } from 'node:test';
import { bookRoadshow } from '../../src/view/players/booking';
import assert from 'node:assert/strict';
import { theatre } from '../support/theatre';
import { marchingSheep } from '../combat/entrants';
import { fenceSeats, standsLayout } from './stand-fixture';
import { laneDepth } from '../../src/view/players/runway';
import { Player } from '../../src/view/players/player';
import {
  flungActor,
  flyToGlass,
  type Remains,
} from '../../src/view/players/fall';

before(() => bookRoadshow());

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
      player: new Player('sheep', art),
    };
    assert.equal(row.carry(uid, remains), true);
    return remains.player?.view;
  };
  for (let i = 0; i < 6; i++) events.push(...play());
  const tip = stage.fx.getChildByLabel('drive contact', true);
  if (!tip) throw new Error('Missing drive contact');
  const first = put(head.uid);
  for (let i = 0; i < 7; i++) events.push(...play());
  const body = s.missiles.find((m) => m.uid === head.uid);
  if (!body) throw new Error('lost drive');
  assert.ok(
    Math.abs(tip.x - body.d + laneDepth(stage.layout.span, body.d)) < 0.01,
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
  assert.equal(first?.parent, tip.parent);
  assert.equal(second?.parent, first?.parent);
  assert.equal(third?.parent, first?.parent);
  assert.notEqual(first?.rotation, second?.rotation);
  for (let i = 0; i < 87; i++) play();
  assert.equal(first?.destroyed, true);
  assert.equal(third?.destroyed, true);
  assert.equal(tip.visible, false);
  assert.equal(s.tally.hits, 5);
});

void test('a fresh world releases the cast in flight on the right and retires the drive on the left even through a held frame', async (t) => {
  const { s, art, stage, row, play } = await fenceSeats(t, 5);
  stage.layout = standsLayout(1300, 760);
  await art.prepareStop(s.route, 0);
  const e = marchingSheep(s, 0, 1);
  marchingSheep(s, 0, -1);

  play('S');
  const sprite = new Player('sheep', art);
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
  const tips = stage.fx.getChildrenByLabel('drive contact', true);
  assert.deepEqual(
    tips.map((r) => r.visible),
    [true, true],
  );
  row.arrive(s);
  assert.deepEqual(
    tips.map((r) => r.visible),
    [false, false],
  );
  assert.equal(sprite.view.destroyed, true);
});

void test('a platter flies past the jumping pony on either side and fills the camera before one impact', async (t) => {
  const art = theatre(t);
  await art.prepareActors(['platter']);
  for (const side of [-1, 1]) {
    const { view: sprite } = new Player('platter', art);
    t.after(() => sprite.destroy({ children: true }));
    sprite.position.set(side * 212, -64);
    sprite.scale.set(-side * 1.5, 1.5);
    const body = { sprite, spin: side * 16.14, base: 1.5, margin: 249, age: 0 };
    const { span, ground, zoom } = standsLayout(568, 320);
    const step = (time: number) => {
      body.age = time;
      return flyToGlass(body, 1 / 30, span, ground / zoom);
    };
    for (let frame = 1; frame <= 8; frame++) {
      assert.equal(step(frame / 30), false);
    }
    assert.ok(side * sprite.x > 320 && side * sprite.x < span);
    assert.ok(sprite.y < -225);
    assert.equal(Math.sign(sprite.scale.x), -side);
    assert.ok(sprite.scale.y > 5 && sprite.alpha > 0.57);
    assert.equal(step(0.3), true);
    assert.ok(Math.abs(sprite.scale.y - 6.9) < 0.001);
    assert.ok(Math.abs(sprite.alpha - 0.4) < 0.001);
  }
});

void test('a centred head and two side impacts keep distinct landing spots on narrow glass', async (t) => {
  const art = theatre(t);
  await art.prepareCommon();
  const { span, zoom, ground } = standsLayout(320, 568);
  for (const x of [0, 162, 400]) {
    const height = x === 400 ? 150 : 46;
    const sprite = flungActor({
      texture: art.common('sprites/ghost-head'),
      x,
      y: -90,
      width: height,
      height,
      flip: 1,
      blood: 0x9fe8ff,
    });
    t.after(() => sprite.destroy());
    const body = {
      sprite,
      spin: 12,
      base: sprite.scale.y,
      margin: height * 1.5 + 24,
      age: 0,
    };
    for (let frame = 1; frame <= 5; frame++) {
      body.age = frame / 15;
      assert.equal(flyToGlass(body, 1 / 15, span, ground / zoom), frame === 5);
    }
    if (x === 0) assert.equal(sprite.x, 0);
    else if (x === 162) assert.ok(sprite.x > 125 && sprite.x < 180);
    else assert.ok(sprite.x > 240 && sprite.x < span);
  }
});
