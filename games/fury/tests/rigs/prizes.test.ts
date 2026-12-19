import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createFury } from '../../src/sim/sim';
import { contactStage } from '../support/contacts';
import { STEP, SWEET } from '../../src/sim/tuning';
import type { ActorId } from '../../src/sim/content/roster';
import type { Side } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import {
  alleyDepth,
  alleyRise,
  alleyScale,
} from '../../src/view/players/alley';
import { Player } from '../../src/view/players/player';
import { booking } from '../../src/view/players/roles';
import { marchingSheep } from '../combat/entrants';

function perform(t: TestContext, actor: ActorId) {
  const art = new FuryArt();
  const player = new Player(actor, art);
  const { rig } = booking(actor);
  const root = player.view.children[0];
  const e = marchingSheep(createFury({ seed: 10 }), 0, 1);
  e.actor = actor;
  e.kind = 'pinata';
  t.after(() => {
    player.view.destroy();
    assert.equal(root?.destroyed, true);
    art.dispose();
  });
  const attachment = (slot: string) => {
    const at = rig.slotIndex.get(slot);
    if (at === undefined) throw new Error('Missing ' + slot);
    return rig.attachments[player.pose.attachment[at] ?? -1] ?? 'hidden';
  };
  const radians = (bone: string) => {
    const at = rig.boneIndex.get(bone);
    if (at === undefined) throw new Error('Missing ' + bone);
    return player.pose.local[6 * at + 2] ?? 0;
  };
  return { e, player, attachment, radians };
}

void test('all three flying pigs go from smug to screaming to cracked and show loose change after one bounce', (t) => {
  for (const actor of ['piggy', 'biggles', 'brunnhilde'] as const) {
    const { e, player, attachment } = perform(t, actor);
    const moods = [5, 4, 2, 1, 0].map((flips) => {
      e.flips = flips;
      player.update(e, 100, 0.25);
      return [attachment('bank'), attachment('change')];
    });
    assert.deepEqual(moods, [
      ['0', 'hidden'],
      ['1', '3'],
      ['1', '3'],
      ['2', '3'],
      ['2', '3'],
    ]);
  }
});

void test('the escaping banks tuck away the coin and kick their skates, wings or braid into motion', (t) => {
  for (const [actor, joint] of [
    ['piggy', 'stilts'],
    ['biggles', 'wing'],
    ['brunnhilde', 'plait'],
  ] as const) {
    const { e, player, attachment, radians } = perform(t, actor);
    e.flips = 5;
    player.update(e, 68, 2.5);
    const caught = radians(joint);
    player.scramble();
    assert.equal(radians(joint), caught);
    assert.equal(attachment('bank'), '1');
    assert.equal(attachment('change'), 'hidden');
    player.scramble(0);
    const planted = radians(joint);
    player.scramble(0.3);
    assert.ok(Math.abs(radians(joint) - planted) > 0.2);
    if (actor === 'brunnhilde') assert.equal(attachment('note'), '5');
    e.flips = 1;
    player.update(e, 68, 3);
    assert.equal(attachment('change'), '3');
    player.scramble();
    assert.equal(attachment('bank'), '2');
    assert.equal(attachment('change'), 'hidden');
  }
});

function miss(t: TestContext, actor: ActorId, side: Side, stop = 1) {
  const { s, actors, cast, pony, draw, advance } = contactStage(t);
  s.stop = stop;
  const e = marchingSheep(s, 0, side);
  e.actor = actor;
  e.kind = 'pinata';
  e.flips = 5;
  draw(290);
  const body = actors.getChildByLabel(actor);
  if (!body) assert.fail('No prize at contact');
  const scale = body.scale.y;
  const coins = s.tally.coins;
  let ev;
  while (!ev && s.time < 1) {
    draw(290);
    ev = advance().find((event) => event.type === 'bonk');
  }
  if (!ev || ev.uid !== e.uid) assert.fail('No missed catch');
  cast.contact(pony, s, ev);
  assert.equal(s.enemies.includes(e), false);
  assert.equal(s.tally.coins, coins);
  const start = s.time;
  function frame(tick: number, span = 290) {
    s.time = start + tick * STEP;
    draw(span);
    return cast.where(e.uid);
  }
  return { body, scale, frame };
}

void test('missed banks squash, turn in midair and run out under the next kick on either side', (t) => {
  for (const actor of ['piggy', 'brunnhilde', 'biggles'] as const) {
    for (const side of [-1, 1] as const) {
      const { body, scale, frame } = miss(t, actor, side);
      frame(0);
      assert.equal(body.scale.x, side * scale * 0.75);
      assert.ok(body.scale.y > scale);
      const y = body.y;
      frame(14);
      assert.ok(body.y < y - 28 && side * body.scale.x > 0);
      frame(20);
      assert.ok(Math.abs(body.scale.x) > scale * 0.4);
      assert.ok(Math.abs(body.scale.x) < scale * 0.7);
      frame(27);
      assert.ok(side * body.scale.x < 0 && body.y < y - 15);
      frame(33);
      if (actor === 'biggles') {
        assert.equal(body.scale.y, scale);
        assert.ok(body.y < y - 110);
      } else assert.ok(body.scale.y < scale * 0.9 && body.y > y);
      frame(48);
      if (actor === 'biggles') assert.ok(body.y < y - 120);
      assert.ok(side * body.x > 190 && side * body.x < 290);
      assert.ok(body.zIndex > 3 && body.zIndex < 13);
      assert.equal(body.alpha, 1);
      const here = frame(48, 750);
      assert.deepEqual(frame(48), here);
      assert.equal(here?.x, body.x);
      assert.equal(here?.y, body.y);
      frame(65);
      assert.ok(side * body.x > 290);
      assert.equal(body.alpha, 1);
      assert.equal(frame(95), null);
      assert.equal(body.destroyed, true);
      assert.equal(frame(95, 750), null);
    }
  }
});

void test('a missed basketball keeps dribbling across a wide stage while unclaimed dentures still bounce away', (t) => {
  const { frame, body } = miss(t, 'piggy', -1, 3);
  frame(0, 750);
  frame(90, 750);
  assert.ok(body.x < -470 && body.scale.x > 0);
  assert.equal(body.alpha, 1);
  assert.equal(frame(155, 750), null);
  const jaw = miss(t, 'braces', 1);
  jaw.frame(0);
  jaw.frame(18);
  assert.ok(jaw.body.alpha > 0 && jaw.body.alpha < 1);
  assert.equal(jaw.frame(27), null);
});

void test('a caught pig returns across the pony for a final paying kick and leaves on the shoe release', (t) => {
  const { s, actors, cast, draw, advance } = contactStage(t);
  const pig = marchingSheep(s, STEP, 1);
  pig.actor = 'piggy';
  pig.kind = 'pinata';
  pig.flips = 1;
  draw();
  const body = actors.getChildByLabel(pig.actor);
  if (!body) assert.fail('Missing pig');
  t.after(() => body.destroy({ children: true }));
  const first = advance('R').find((ev) => ev.type === 'flip');
  assert.equal(first?.uid, pig.uid);
  assert.equal(first?.coins, 3);
  draw();
  while (pig.path.type === 'arc' && s.time < 2) {
    advance();
    draw();
  }
  assert.equal(actors.getChildByLabel(pig.actor), body);
  assert.ok(body.x < 0 && body.scale.x < 0);
  const payout = advance('L').find((ev) => ev.type === 'kill');
  assert.equal(payout?.uid, pig.uid);
  assert.ok(s.tally.coins > 3);
  draw();
  assert.equal(cast.blows.held(pig.uid), true);
  for (let tick = 0; tick < 7; tick++) advance();
  draw();
  assert.equal(cast.where(pig.uid), null);
  assert.equal(body.parent, null);
});

void test('both wind-up jaws chatter while their key twists and a chicken pin flaps its wings in different directions', (t) => {
  for (const actor of ['braces', 'frenchie'] as const) {
    const { player, radians } = perform(t, actor);
    player.flail(0);
    const key = radians('key');
    player.flail(0.31);
    assert.ok(radians('key') < key - 0.3);
    assert.ok(radians('nose') > 0.1);
  }
  const { player, radians } = perform(t, 'pulletPin');
  player.flail(0);
  assert.ok(radians('wing') < -0.5);
  assert.ok(radians('tip') > 0.4);
});

void test('the holes turn half a revolution while the eyes and contact patch stay on the front of a rolling ball', (t) => {
  const { player, radians } = perform(t, 'gutterBall');
  player.roll(0);
  const eye = radians('panic');
  const x = player.contact.x;
  player.roll(118);
  assert.ok(Math.abs(radians('ball') + Math.PI) < 0.0001);
  assert.equal(radians('panic'), eye);
  assert.equal(x, -36);
  assert.equal(player.contact.x, x);
});

void test('the farthest recorded Rampage strike stays in sight on a narrow phone, with the strike spot untouched on every screen', () => {
  for (const span of [290, 380, 750]) {
    assert.equal(alleyDepth(span, SWEET), 0);
    const pin = 436;
    const depth = alleyDepth(span, pin);
    assert.ok(pin - depth + 44 * alleyScale(depth) <= span);
    assert.ok(alleyRise(depth) <= 170);
    assert.ok(560 - alleyDepth(span, 560) > Math.min(520, span + 48));
  }
  assert.equal(alleyDepth(750, 436), 0);
});

void test('a dodger thrown over Buttercup at full tempo covers the release in smooth 30 Hz steps', (t) => {
  const { s, cast, draw, advance } = contactStage(t);
  s.grid.beat = 60 / 160 / 1.2;
  const toe = marchingSheep(s, STEP, -1);
  toe.kind = 'dodger';
  toe.actor = 'bigToe';
  toe.flips = 1;
  draw(290);
  const flip = advance('L').find((e) => e.type === 'flip');
  assert.equal(flip?.uid, toe.uid);
  advance();
  advance();
  draw(290);
  function frame() {
    for (let tick = 0; tick < 4; tick++) advance();
    draw(290);
    const at = cast.where(toe.uid);
    if (!at) assert.fail('Missing airborne dodger');
    return at;
  }
  let from = frame();
  assert.equal(cast.blows.held(toe.uid), true);
  for (let i = 0; i < 5; i++) {
    const to = frame();
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    assert.ok(distance < 141, 'Single-frame leap of ' + distance);
    from = to;
  }
  assert.ok(from.x > 80 && from.y < -190);
  assert.equal(cast.blows.busy(toe.uid), false);
});
