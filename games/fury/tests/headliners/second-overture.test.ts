import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import { bossAmmo } from '../../src/sim/content/realms';
import { STEP } from '../../src/sim/tuning';
import { bossBout } from '../combat/late-cast';
import { playFury, stepOnce } from '../support/fury-bot';
import {
  findPerformer,
  rehearseOpening,
  packedVictims,
  sparringRing,
} from './rehearsal';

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

function blueVolley(t: TestContext, stop: number, span: number) {
  const { s, host } = bossBout(stop);
  const { cast, lane } = sparringRing(t, span);
  cast.update(s, s.time, 0, span);
  const body = findPerformer(lane, 'blueSun');
  const hand = findPerformer(body, 'loaded');
  const draw = (tick: number) => {
    const before = s.step;
    const events = playFury(s, () => s.step === tick, 6);
    assert.equal(s.step, tick);
    for (const ev of events) {
      if (ev.type !== 'shot' || ev.owner !== host.uid) continue;
      cast.fire(s, host.uid, ev.uid);
      cast.enter(s, ev.uid, span);
    }
    cast.update(s, s.time, STEP * (tick - before), span);
  };
  return { s, host, body, lane, hand, draw };
}

void test('the first blue egg flies from the coffin without a blank frame before the second throw on either wing', (t) => {
  for (const [stop, span] of [
    [95, 290],
    [119, 417],
  ] as const) {
    const { s, host, body, lane, hand, draw } = blueVolley(t, stop, span);
    draw(171);
    const first = hand.getGlobalPosition();
    const height = hand.height * body.scale.y;
    draw(172);
    const pop = findPerformer(lane, 'veiledEgg');
    assert.ok(Math.hypot(pop.x - first.x, pop.y - first.y) < 0.001);
    assert.equal(host.ammo, 1);
    assert.equal(hand.visible, true);
    const wrist = findPerformer(body, 'coffin');
    const start = hand.getGlobalPosition();
    const edge = wrist.getGlobalPosition();
    assert.ok(Math.hypot(start.x - edge.x, start.y - edge.y) < 34);
    let prior = start;
    for (let tick = 173; tick < 207; tick++) {
      draw(tick);
      assert.equal(hand.visible, true);
      const next = hand.getGlobalPosition();
      assert.ok(Math.abs(hand.height * body.scale.y - height) < 0.001);
      assert.ok(Math.hypot(next.x - prior.x, next.y - prior.y) < height / 4);
      prior = next;
    }
    const helmet = findPerformer(lane, 'tin helmet');
    const cap = helmet.getGlobalPosition();
    // The pupils start 61 pixels above centre in the 288-pixel cell.
    // Even the low strap below the 62% anchor should clear them.
    assert.ok(cap.y + helmet.height * 0.38 < prior.y - height * 0.22);
    assert.ok(cap.y > prior.y - height * 0.5);
    draw(207);
    const second = lane.getChildrenByLabel('veiledEgg').find((e) => e !== pop);
    if (!second) assert.fail('No live ricochet');
    assert.ok(Math.hypot(second.x - prior.x, second.y - prior.y) < 0.001);
    assert.equal(hand.visible, false);
    assert.equal(host.ammo, 0);
    assert.deepEqual(
      s.enemies.filter((e) => e.owner === host.uid).map((e) => e.born),
      [172 * STEP, 207 * STEP],
    );
    assert.equal(lane.getChildrenByLabel('tin helmet').length, 1);
    assert.equal(findPerformer(lane, 'tin helmet'), helmet);
    assert.ok(Math.hypot(helmet.x - cap.x, helmet.y - cap.y) < 0.001);
    draw(228);
    const turn = second.rotation;
    assert.ok(Math.abs(turn) > Math.PI / 2);
    assert.equal(helmet.rotation, turn);
    const up =
      (second.y - helmet.y) * Math.cos(turn) -
      (second.x - helmet.x) * Math.sin(turn);
    assert.ok(Math.abs(up - (prior.y - cap.y)) < 0.001);
  }
});

void test('two eggs jostle on the Blue Bastard’s coffin after the funeral and the spare keeps its place on launch', (t) => {
  for (const stop of [95, 119]) {
    const { lane, body, hand, draw } = blueVolley(t, stop, 290);
    const spare = findPerformer(body, 'brother');
    assert.equal(spare.visible, false);
    draw(143);
    assert.equal(spare.visible, true);
    assert.equal(findPerformer(body, 'panicEgg').parent?.visible, false);
    const rest = spare.y;
    const eye = () =>
      spare.toGlobal({
        x: spare.width / Math.abs(spare.scale.x) / 4,
        y: 0,
      });
    assert.ok(Math.abs(eye().y - spare.getGlobalPosition().y) < 0.001);
    for (const tick of [153, 162, 171]) {
      draw(tick);
      assert.equal(spare.visible && hand.visible, true);
      const a = hand.getGlobalPosition();
      const b = spare.getGlobalPosition();
      assert.ok(Math.abs(a.x - b.x) > 43);
      if (tick === 153) {
        assert.ok(Math.abs(eye().y - b.y) > 7);
        assert.ok(spare.y - rest > 18);
      }
    }
    const start = spare.getGlobalPosition();
    const before = eye();
    assert.ok(Math.abs(before.y - start.y) < 0.001);
    draw(172);
    const next = hand.getGlobalPosition();
    assert.equal(spare.visible, false);
    assert.ok(Math.hypot(next.x - start.x, next.y - start.y) < 4);
    const gaze = hand.toGlobal({ x: hand.width / hand.scale.x / 4, y: 0 });
    assert.ok(Math.hypot(gaze.x - before.x, gaze.y - before.y) < 5);
    draw(187);
    assert.equal(lane.getChildrenByLabel('tin helmet').length, 0);
    for (const tick of [188, 190, 195, 203, 206]) {
      draw(tick);
      const cap = findPerformer(lane, 'tin helmet');
      const held = hand.getGlobalPosition();
      assert.ok(held.y - cap.y > 0.32 * hand.height * body.scale.y);
    }
  }
});

void test('a damaged opening cancels the second egg while an intact coffin retires both rounds on the cut', (t) => {
  const mount = rehearseOpening(t);
  for (const broken of [true, false]) {
    const { s, e, body, play, player } = mount(95, 11, 290);
    if (broken) wound(s, e, e.hp, 'blast', 'good');
    play(0.95);
    const spare = findPerformer(body, 'brother');
    assert.equal(spare.visible, !broken);
    assert.equal(findPerformer(body, 'loaded').visible, true);
    player.finish(s.time);
    assert.equal(spare.visible, false);
    assert.equal(findPerformer(body, 'loaded').visible, false);
    if (broken) {
      playFury(s, () => e.count > 0, 2);
      assert.equal(e.ammo, 0);
      assert.equal(
        s.enemies.filter((other) => other.owner === e.uid).length,
        1,
      );
    }
  }
});

void test('a slow draw on the return perch finds the same unarmoured blue egg in the same grip as a tick-by-tick reload', (t) => {
  const fast = blueVolley(t, 95, 417);
  const slow = blueVolley(t, 95, 417);
  const start = fast.host.side;
  for (const row of [fast, slow]) {
    row.draw(172);
    row.draw(207);
    row.draw(350);
    row.draw(512);
    assert.equal(row.host.side, -start);
    assert.equal(findPerformer(row.body, 'panicEgg').parent?.visible, false);
    assert.equal(findPerformer(row.body, 'brother').visible, true);
  }
  for (const tick of [522, 532, 542, 548]) {
    slow.draw(tick);
    while (fast.s.step < tick) fast.draw(fast.s.step + 1);
    const a = slow.hand.getGlobalPosition(),
      b = fast.hand.getGlobalPosition();
    assert.equal(slow.hand.visible && fast.hand.visible, true);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.001);
    assert.equal(findPerformer(slow.body, 'brother').visible, false);
    const helmets = slow.lane.getChildrenByLabel('tin helmet');
    assert.equal(helmets.length, 1);
    assert.equal(Math.sign(helmets[0]?.x ?? 0), start);
  }
  slow.draw(549);
  assert.equal(slow.hand.visible, false);
  assert.equal(slow.host.ammo, 0);
});
