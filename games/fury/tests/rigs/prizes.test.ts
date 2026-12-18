import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createFury } from '../../src/sim/sim';
import { SWEET } from '../../src/sim/tuning';
import type { ActorId } from '../../src/sim/content/roster';
import { FuryArt } from '../../src/view/art';
import {
  alleyDepth,
  alleyRise,
  alleyScale,
} from '../../src/view/players/alley';
import { wardrobe } from '../../src/view/players/pages';
import { Player } from '../../src/view/players/player';
import { booking } from '../../src/view/players/roles';
import { marchingSheep } from '../combat/entrants';

function perform(t: TestContext, actor: ActorId) {
  const art = new FuryArt();
  const player = new Player(actor, wardrobe(art, actor));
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
