import assert from 'node:assert/strict';
import test from 'node:test';
import { bossAmmo } from '../../src/sim/content/realms';
import { STEP } from '../../src/sim/tuning';
import { stepOnce } from '../support/fury-bot';
import { findPerformer, rehearseOpening, packedVictims } from './rehearsal';

const CAST = [
  ['rent', 5, 'key', 'panicEgg', 'gape', 'keyring'],
  ['sugar', 5, 'toffee', 'sheep', 'face', 'left floss'],
  ['claw', 7, 'grip', 'rooster', 'serve', 'toque prize'],
  ['postmaster', 7, 'uniform', 'stork', 'courier', 'registered wing'],
  ['ray', 7, 'iron', 'goose', 'wing', 'stuck web'],
  ['exorcyst', 3, 'horn', 'ghost', 'halo', 'stolen halo'],
  ['codfish', 3, 'glove', 'flexPig', 'curl', 'last curl'],
  ['chef', 7, 'spoon', 'panicEgg', 'gape', 'hatched toque'],
  ['granny', 5, 'curlers', 'smooch', 'glove', 'bagged shoe'],
  ['forceps', 3, 'lower', 'skeleton', 'skull', 'clapper'],
  ['sphincter', 7, 'ring', 'cake', 'cherry', 'wick'],
  ['brenda', 7, 'fling', 'sheep', 'face', 'wax seal'],
] as const;

void test('midnight acts bring struggling captives in from the edge and hold the first round until the victim is gone', (t) => {
  const mount = rehearseOpening(t);
  for (const [
    i,
    [actor, reverse, pin, role, limb, souvenir],
  ] of CAST.entries()) {
    const sides = [];
    for (const seed of [11, reverse]) {
      const { body, play, e, player, s } = mount(i + 24, seed, 290);
      assert.equal(e.actor, actor);
      sides.push(e.side);
      play(0);
      assert.ok(body.x * e.side > 480, actor);
      const loaded = findPerformer(body, 'loaded');
      play(0.31);
      const guest = findPerformer(body, role);
      const witness = findPerformer(guest, limb);
      const trophy = findPerformer(body, souvenir);
      assert.equal(guest.parent?.parent?.label, pin, actor);
      assert.equal(guest.visible, true, actor);
      assert.equal(loaded.visible, false, actor);
      assert.equal(trophy.visible, false, actor);
      const point = guest.toGlobal({ x: 0, y: 0 });
      assert.ok(
        point.x * e.side > 55 && point.x * e.side < 225,
        actor + ' x ' + point.x,
      );
      assert.ok(point.y < 0 && point.y > -262, actor + ' y ' + point.y);
      const start = witness.rotation;
      play(0.39);
      assert.notEqual(witness.rotation, start, actor);
      assert.ok(Math.abs(player.entrance - 0.39) < 0.00001);
      play(0.64);
      assert.equal(trophy.visible, true, actor);
      assert.equal(loaded.visible, false, actor);
      play(0.71);
      assert.equal(guest.visible, false, actor);
      play(0.96);
      assert.equal(loaded.visible, true, actor);
      assert.equal(s.tally.kills, 0);
      player.dispose();
      assert.equal(trophy.destroyed, true);
      assert.equal(witness.destroyed, true);
    }
    assert.deepEqual(
      sides.sort((a, b) => a - b),
      [-1, 1],
      actor,
    );
  }
});

void test('missing all three beats on a wide stage leaves one real loaded round and no stranded captive', (t) => {
  const mount = rehearseOpening(t);
  for (const [i, [actor, , , role]] of CAST.entries()) {
    const { s, e, body, play, player } = mount(i + 24, 11, 580);
    const due = e.next;
    play(0.29);
    const guest = findPerformer(body, role);
    const loaded = findPerformer(body, 'loaded');
    assert.equal(guest.visible, true, actor);
    play(1.001);
    assert.equal(player.entrance, 1);
    assert.equal(guest.parent?.visible, false, actor);
    assert.equal(loaded.visible, true);
    while ((s.step + 1) * STEP < due) stepOnce(s);
    player.update(s, e, s.time);
    assert.equal(e.next, due);
    assert.deepEqual([loaded.x, loaded.y], [player.muzzle.x, player.muzzle.y]);
    const events = stepOnce(s);
    const fired = events.filter(
      (ev) => ev.type === 'shot' && ev.owner === e.uid,
    );
    assert.equal(fired.length, 1, actor);
    assert.equal(
      s.enemies.find((a) => a.owner === e.uid)?.actor,
      bossAmmo(actor),
    );
    player.fire(s.time);
    assert.equal(loaded.visible, false);
    player.finish(s.time + 0.1);
    assert.equal(guest.parent?.visible, false, actor);
    assert.equal(s.tally.kills, 0);
  }
});

function distance(
  a: ReturnType<typeof findPerformer>,
  x: number,
  y: number,
  b: ReturnType<typeof findPerformer>,
  u: number,
  v: number,
) {
  const one = a.toGlobal({ x, y });
  const two = b.toGlobal({ x: u, y: v });
  return Math.hypot(one.x - two.x, one.y - two.y);
}

void test('the key turns inside the egg’s mouth and the bishop peels the halo directly off the ghost on either side', (t) => {
  const mount = rehearseOpening(t);
  for (const seed of [11, 5]) {
    const { body, play } = mount(24, seed, 580);
    play(0.502);
    const gap = distance(
      findPerformer(body, 'key'),
      -112,
      31,
      findPerformer(body, 'gape'),
      -5,
      0,
    );
    assert.ok(gap < 0.001, 'key misses by ' + gap);
  }
  for (const seed of [11, 3]) {
    const { body, play } = mount(29, seed, 580);
    const halo = findPerformer(body, 'halo');
    const stolen = findPerformer(body, 'stolen halo');
    play(0.442);
    assert.equal(halo.renderable, true);
    assert.equal(stolen.visible, false);
    play(0.4431);
    const gap = distance(halo, 0, 0, stolen, 0, 0);
    assert.equal(halo.renderable, false);
    assert.equal(stolen.visible, true);
    assert.ok(gap < 0.01, 'halo misses by ' + gap);
  }
});

void test('the Postmaster stamps the courier and sends its loose wing above the cap on either side of level 100', (t) => {
  const mount = rehearseOpening(t);
  for (const [seed, span] of [
    [11, 290],
    [12, 418],
  ] as const) {
    const { body, play, e } = mount(99, seed, span);
    const cap = findPerformer(body, 'cap');
    const wing = findPerformer(body, 'flight cancelled');
    const stamp = findPerformer(body, 'registered wing');
    play(0.506);
    assert.equal(stamp.visible, true);
    assert.equal(wing.visible, false);
    play(0.510001);
    const uniform = findPerformer(body, 'uniform');
    assert.ok(distance(uniform, -128, 59, wing, 0, 0) < 0.01);
    for (const p of [0.68, 0.72, 0.76]) {
      play(p);
      assert.equal(wing.visible, true);
      const top = cap.toLocal({ x: 0, y: 0 }, wing);
      assert.ok(top.y < -55, 'wing still behind the stamp at ' + top.y);
      const point = wing.toGlobal({ x: 0, y: 0 });
      assert.ok(point.x * e.side > 110 && point.x * e.side < span - 26);
      assert.ok(point.y > -325);
    }
    play(0.86);
    assert.equal(wing.visible, false);
    assert.equal(stamp.visible, true);
  }
});

void test('the forceps catch the moving ribs and Brenda’s peck throws the living seal onto the farm deed', (t) => {
  const mount = rehearseOpening(t);
  for (const seed of [11, 3]) {
    const { body, play } = mount(33, seed, 580);
    const cage = findPerformer(body, 'cage');
    for (const part of ['lower', 'upper']) {
      play(0.412);
      const blade = findPerformer(body, part);
      assert.ok(distance(cage, 0, -1, blade, -79, -16) > 45);
      play(0.531);
      const gap = distance(cage, 0, -1, blade, -79, -16);
      assert.ok(gap < 6, part + ' misses by ' + gap);
    }
  }
  for (const seed of [11, 7]) {
    const { body, play } = mount(35, seed, 290);
    const heart = findPerformer(body, 'wax seal');
    const deed = findPerformer(body, 'signed in blood');
    play(0.5161);
    assert.equal(heart.visible, true);
    assert.equal(deed.visible, false);
    assert.ok(
      distance(findPerformer(body, 'beak'), -89, -38, heart, 0, 0) < 16,
    );
    play(0.635);
    assert.ok(distance(deed, 0, 0, heart, 0, 0) > 35);
    play(0.757);
    assert.equal(deed.visible, true);
    assert.ok(distance(deed, 0, 0, heart, 0, 0) < 0.001);
  }
});

void test('the Hand of Cod keeps the pig’s eyes visible on the lift and traps its body between both fingers', (t) => {
  const mount = rehearseOpening(t);
  for (const seed of [11, 3]) {
    const { body, play } = mount(30, seed, 290);
    const pig = findPerformer(body, 'flexPig');
    const face = findPerformer(pig, 'chin');
    const thumb = findPerformer(body, 'thumb');
    const index = findPerformer(body, 'index');
    for (const frame of [0.31, 0.34, 0.37, 0.4]) {
      play(frame);
      const eyes = thumb.toLocal({ x: 3, y: -20 }, face);
      assert.ok(eyes.x > 19 && eyes.y > 47 && eyes.y < 68);
      assert.ok(pig.scale.y > 1);
    }
    for (const frame of [0.494, 0.509, 0.535]) {
      play(frame);
      assert.ok(pig.scale.y < 0.36);
      assert.ok(distance(pig, 0, 0, thumb, 0, 90) < 18);
      assert.ok(distance(pig, 0, 0, index, 0, 78) < 22);
    }
  }
});

void test('all twelve midnight victims travel on costume pages already packed for every home, guest and overtime booking', () => {
  const first = packedVictims(CAST, 24, 36);
  assert.equal(first.size, 12);
  assert.deepEqual(packedVictims(CAST, 36, 60), first);
});
