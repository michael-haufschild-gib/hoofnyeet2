import assert from 'node:assert/strict';
import test from 'node:test';
import { bossAmmo } from '../../src/sim/content/realms';
import { STEP } from '../../src/sim/tuning';
import { stepOnce } from '../support/fury-bot';
import { findPerformer, rehearseOpening, packedVictims } from './rehearsal';

const CAST = [
  ['organCart', 3, 'grin', 'flexPig', 'curl', 'bicep'],
  ['floss', 3, 'drill', 'sheep', 'face', 'spun molar'],
  ['popcorn', 7, 'straw', 'smooch', 'glove', 'stiletto'],
  ['frostbite', 7, 'blade', 'goose', 'wing', 'severed goose'],
  ['blender', 5, 'jar', 'panicEgg', 'gape', 'egg eye'],
  ['toasterBoss', 7, 'skull', 'rooster', 'serve', 'drumstick'],
  ['shitbeard', 7, 'gun', 'rescue', 'front', 'siren'],
  ['maitre', 5, 'jaw', 'cake', 'leer', 'pie tin'],
  ['widow', 3, 'grill', 'flexPig', 'punch', 'spare ribs'],
  ['dove', 7, 'face', 'ghost', 'haunt', 'wet sheet'],
  ['rites', 7, 'head', 'skeleton', 'skull', 'hot wax'],
  ['blueSun', 3, 'coffin', 'panicEgg', 'cap', 'poached eye'],
] as const;

void test('a fast matinee on either side of a phone keeps every struggling victim on the working joint before the blow', (t) => {
  const mount = rehearseOpening(t);
  for (const [i, [name, reverse, bone, role, limb, prop]] of CAST.entries()) {
    const sides = [];
    for (const seed of [11, reverse]) {
      const { e, body, play, player } = mount(i + 12, seed, 290);
      sides.push(e.side);
      assert.equal(e.actor, name);
      play(0);
      assert.ok(body.x * e.side > 420, name);
      play(0.315);
      const guest = findPerformer(body, role);
      assert.equal(guest.parent?.parent?.label, bone, name);
      assert.equal(guest.visible, true);
      const point = guest.toGlobal({ x: 0, y: 0 });
      assert.ok(
        point.x * e.side > 60 && point.x * e.side < 235,
        name + ' x ' + point.x,
      );
      assert.ok(point.y < -35 && point.y > -272, name + ' y ' + point.y);
      const joint = findPerformer(guest, limb);
      const tremor = joint.rotation;
      play(0.38);
      assert.notEqual(joint.rotation, tremor, name);
      assert.ok(Math.abs(player.entrance - 0.38) < 0.0001);
      play(0.61);
      assert.equal(findPerformer(body, prop).visible, true, name);
      assert.equal(findPerformer(body, 'loaded').visible, false);
      play(0.72);
      assert.equal(guest.visible, false, name);
      play(0.97);
      assert.equal(guest.parent?.visible, false);
      assert.equal(findPerformer(body, 'loaded').visible, true);
      player.dispose();
      assert.equal(joint.destroyed, true);
    }
    assert.deepEqual(
      sides.sort((a, b) => a - b),
      [-1, 1],
    );
  }
});

void test('skipping the whole gag on a wide stage still hands the first round to its shooter on the original cue', (t) => {
  const mount = rehearseOpening(t);
  for (const [i, [actor, , , role]] of CAST.entries()) {
    const { s, e, body, player, play, arc } = mount(i + 12, 11, 580);
    const due = e.next;
    play(0.283);
    const guest = findPerformer(body, role);
    assert.equal(guest.visible, true);
    play(1.001);
    assert.equal(player.entrance, 1);
    assert.equal(guest.parent?.visible, false);
    assert.equal(s.tally.kills, 0);
    assert.equal(e.next, due);
    assert.equal(findPerformer(body, 'loaded').visible, true);
    while ((s.step + 1) * STEP < due) stepOnce(s);
    const events = stepOnce(s);
    assert.equal(
      events.some((ev) => ev.type === 'shot' && ev.owner === e.uid),
      true,
      actor,
    );
    const round = s.enemies.find((a) => a.owner === e.uid);
    assert.equal(round?.actor, bossAmmo(actor));
    player.fire(due);
    assert.equal(findPerformer(body, 'loaded').visible, false);
    player.finish(arc.at + arc.span * 0.41);
    assert.equal(guest.parent?.visible, false);
  }
});

void test('traveling victims use costume sheets packed at every host and guest booking on the second circuit', () => {
  assert.equal(packedVictims(CAST, 12, 25).size, 12);
});

void test('the match meets its fuse, the serving tray meets the teeth and the funeral hat slams into the coffin from both sides', (t) => {
  const mount = rehearseOpening(t);
  const strikes = [
    [18, 7, 0.345, 'gun', 32, -57, 'match', -60, -59],
    [19, 5, 0.49, 'jaw', 0, -17, 'skull', -11, 55],
    [20, 3, 0.49, 'grill', -48, -40, 'mitt', -110, 34],
    [23, 3, 0.502, 'coffin', 78, -15, 'veil', 0, 55],
  ] as const;
  for (const [stop, reverse, p, bone, x, y, striker, u, v] of strikes) {
    for (const seed of [11, reverse]) {
      const { body, play } = mount(stop, seed, 580);
      play(p);
      const start = findPerformer(body, bone).toGlobal({ x, y });
      const end = findPerformer(body, striker).toGlobal({ x: u, y: v });
      const gap = Math.hypot(end.x - start.x, end.y - start.y);
      assert.ok(gap < 10, striker + ' misses ' + bone + ' by ' + gap);
    }
  }
});

void test('Father Floss seats the spinning drill inside the moving jaw on both sides until the sheep comes apart', (t) => {
  const mount = rehearseOpening(t);
  for (const seed of [11, 3]) {
    const { body, play } = mount(13, seed, 580);
    const bit = findPerformer(body, 'drill');
    const jaw = findPerformer(findPerformer(body, 'sheep'), 'face');
    for (const p of [0.293, 0.352, 0.394, 0.446, 0.481, 0.516, 0.566]) {
      play(p);
      const point = bit.toGlobal({ x: -144, y: 6 });
      const mouth = jaw.toGlobal({ x: 12, y: -1.5 });
      assert.ok(
        Math.hypot(point.x - mouth.x, point.y - mouth.y) < 3,
        'loose tooth at ' + p,
      );
    }
  }
});

void test('the Soul Toaster keeps the severed chef on its moving lever long after the live bird has disappeared', (t) => {
  const mount = rehearseOpening(t);
  for (const seed of [11, 7]) {
    const { body, play } = mount(17, seed, 290);
    const head = findPerformer(body, 'cook knob');
    const lever = findPerformer(body, 'lever');
    play(0.36);
    assert.equal(head.visible, false);
    play(0.61);
    assert.ok(head.x > 25);
    const spin = head.rotation;
    play(0.81);
    assert.ok(head.rotation < spin - 4);
    const prior = head.toGlobal({ x: 0, y: 0 });
    play(1.06);
    assert.equal(findPerformer(body, 'rooster').parent?.visible, false);
    assert.equal(head.visible, true);
    assert.equal(head.parent, lever);
    assert.equal(head.x, -59);
    assert.ok(Math.abs(head.toGlobal({ x: 0, y: 0 }).y - prior.y) > 1);
  }
});
