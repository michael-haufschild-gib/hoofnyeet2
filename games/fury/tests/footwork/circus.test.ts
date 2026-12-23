import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { actorPath } from '../../src/view/players/program';
import { theatre } from '../support/theatre';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { CircusShow } from '../../src/view/footwork/circus/show';

async function bigTop(t: TestContext) {
  const art = theatre(t, 1152, 864);
  await art.load('/arcade/cast/stunt-circus.webp');
  await art.load(actorPath('sheep'));
  const show = new CircusShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  const find = (label: string) => {
    const part = show.view.getChildByLabel(label, true);
    if (!part) assert.fail('No ' + label);
    return part;
  };
  const seen = (label: string) =>
    show.view.getChildrenByLabel(label, true).filter((n) => n.visible);
  const draw = (tick: number, w = 390, h = 531) => show.draw(tick * STEP, w, h);
  return { show, art, draw, find, seen };
}

void test('every circus act lands all practice hits in the correct lanes on both mirror performances', async (t) => {
  const { show, draw, seen } = await bigTop(t);
  for (const code of [
    'LLRRX.LL',
    'LLRRX.RR',
    'LLRRX.LLR',
    'LLRRX.LRL',
    'LLRRX.RX',
  ] as const) {
    const score = commandShow(code);
    for (const side of [-1, 1] as const) {
      show.start(code, side, true);
      for (const cue of score.strikes) {
        draw(cue.tick - 1);
        assert.equal(seen('film contact').length, 0);
        draw(cue.tick);
        const hits = seen('film contact');
        assert.equal(hits.length, cue.count);
        assert.deepEqual(
          new Set(hits.map((q) => Math.sign(q.x - 195))),
          new Set(cue.side ? [-side * cue.side] : [-1, 1]),
        );
      }
      assert.equal(draw(score.ticks + 70), false);
    }
  }
});

void test('the seal balances three screaming heads above a rolling ball planted on the painted nose', async (t) => {
  const { show, draw, find, seen } = await bigTop(t);
  show.start('LLRRX.LL', -1, true);
  for (const tick of [102, 121, 135]) {
    draw(tick);
    const ball = find('circus ball');
    const nose = show.view.toLocal(
      { x: 186 - 147, y: 11 - 281 },
      find('balancing seal'),
    );
    const radius = 138 * Math.abs(ball.scale.y);
    assert.ok(Math.hypot(nose.x - ball.x, nose.y - ball.y - radius) < 0.01);
    const skulls = seen('screaming head');
    assert.equal(skulls.length, 3);
    if (!skulls[2] || !skulls[1] || !skulls[0]) assert.fail('Missing head');
    assert.ok(skulls[2].y < skulls[1].y && skulls[1].y < skulls[0].y);
  }
});

void test('the three screaming mouths cover the painted teeth and leave every eye visible as the seal juggles', async (t) => {
  const { show, draw, find } = await bigTop(t);
  show.start('LLRRX.LL', 1, true);
  for (const tick of [97, 101, 105, 109, 113, 117, 121, 125, 129, 133, 137]) {
    draw(tick);
    for (const [label, lipX, lipY, eyeX, eyeY] of [
      ['clown head', 142, 167, 133, 116],
      ['assistant head', 143, 93, 166, 76],
      ['barker head', 151, 159, 149, 122],
    ] as const) {
      const cut = find(label);
      const jaw = cut.parent?.getChildByLabel('screaming mouth');
      const plate = cut.children[0];
      if (!jaw || !plate) assert.fail('missing part of ' + label);
      const teeth = jaw.toLocal({ x: lipX, y: lipY }, plate);
      const eye = jaw.toLocal({ x: eyeX, y: eyeY }, plate);
      assert.equal(
        inkIn(jaw, teeth.x, teeth.y),
        true,
        label + ' double teeth at ' + tick,
      );
      assert.equal(inkIn(jaw, eye.x, eye.y), false, label + ' eyes at ' + tick);
    }
  }
});

function sleeveSeam(
  sleeve: CircusShow['view'],
  cut: CircusShow['view'],
  x: number,
) {
  const plate = cut.children[0];
  if (!plate) assert.fail('missing ' + cut.label);
  for (const y of [-25, 0, 25]) {
    const point = plate.toLocal({ x, y }, sleeve);
    assert.ok(inkIn(cut, point.x, point.y), cut.label + ' seam');
  }
}

void test('the clown keeps the stray fingertip off his cheek and both ends of each sleeve tucked in through the twist', async (t) => {
  const { show, draw, find, seen } = await bigTop(t);
  show.start('LLRRX.RR', -1, true);
  const clown = find('balloon clown');
  assert.equal(inkIn(clown, 67, 132), false);
  for (const tick of [27, 45, 54, 70, 84, 111, 141, 164]) {
    draw(tick);
    const arms = seen('striped sleeve');
    const hands = seen('clown glove');
    assert.equal(arms.length, 2);
    for (const [i, sleeve] of arms.entries()) {
      const hand = hands[i];
      if (!hand) assert.fail('missing glove');
      sleeveSeam(sleeve, clown, 0);
      sleeveSeam(sleeve, hand, 1);
    }
  }
});

void test('the clown pulls out an intestine and twists it into a dog before the last two impacts', async (t) => {
  const { show, draw, find } = await bigTop(t);
  show.start('LLRRX.RR', 1, true);
  draw(91);
  assert.equal(find('gut knot').visible, true);
  assert.equal(find('balloon dog').visible, false);
  draw(169);
  assert.equal(find('gut knot').visible, false);
  assert.equal(find('balloon dog').visible, true);
  draw(204);
  assert.ok(find('balloon dog').x < 195);
});

void test('wax stays attached until the tent peels away and whips the opposite lane', async (t) => {
  const { show, draw, find } = await bigTop(t);
  show.start('LLRRX.LLR', -1, true);
  draw(103);
  assert.equal(find('wax strip').visible, true);
  draw(134);
  const strip = find('wax strip');
  const tent = find('big top');
  assert.ok(strip.x < 195);
  assert.ok(strip.y > tent.y);
  draw(205);
  assert.ok(strip.x > 195);
});

void test('the assistant hangs onto the revolving wheel then fires her knives into the second live pair', async (t) => {
  const { show, draw, find, seen, art } = await bigTop(t);
  show.start('LLRRX.LRL', 1);
  draw(48);
  const wheel = find('knife wheel');
  const before = wheel.rotation;
  draw(90);
  assert.ok(Math.abs(wheel.rotation - before) > 1);
  show.hit(48, 337, 72, art.actor('sheep'), 1);
  show.hit(83, 364, 55, undefined, 1);
  draw(156);
  assert.deepEqual(
    seen('film contact').map((p) => [p.x, p.y]),
    [
      [48, 337],
      [83, 364],
    ],
  );
  const knives = seen('return knife');
  assert.equal(knives.length, 2);
  const [first, second] = knives;
  if (!first || !second) assert.fail('Missing blade');
  assert.ok(Math.hypot(first.x - 48, first.y - 337) < 0.001);
  assert.ok(Math.hypot(second.x - 83, second.y - 364) < 0.001);
  show.stop();
  assert.equal(draw(215), false);
});

void test('the cannon opens a real gap under the toupee and reels in both cords at landing', async (t) => {
  const { show, draw, find, seen } = await bigTop(t);
  show.start('LLRRX.RX', 1, true);
  draw(178);
  const wig = find('parachute wig');
  const man = find('ringmaster');
  assert.ok(man.y - wig.y > 82);
  assert.equal(seen('hair cord').length, 2);
  const before = [man.x, man.y, wig.x, wig.y];
  draw(178, 782, 295);
  draw(178);
  assert.deepEqual([man.x, man.y, wig.x, wig.y], before);
  draw(228);
  assert.equal(seen('hair cord').length, 0);
  show.start('LLRRX.RX', -1);
  draw(134);
  assert.equal(seen('film contact').length, 0);
});

function inkIn(cut: CircusShow['view'], x: number, y: number): boolean {
  const mask = cut.children[0]?.mask ?? cut;
  if (
    typeof mask === 'number' ||
    !('containsPoint' in mask) ||
    typeof mask.containsPoint !== 'function'
  )
    assert.fail('missing mask on ' + cut.label);
  return mask.containsPoint({ x, y });
}

void test('throwing arms carry only the painted arms and stay joined to the cape through the windup and release', async (t) => {
  const { show, draw, find, seen } = await bigTop(t);
  show.start('LLRRX.LRL', 1, true);
  draw(89);
  const torso = find('assistant cape');
  const [left, right] = seen('throwing arm');
  if (!left || !right) assert.fail('missing arm');
  const layers = (x: number, y: number) =>
    [torso, left, right].map((part) => inkIn(part, x, y));
  assert.deepEqual(layers(94, 67), [true, false, false], 'ponytail');
  assert.deepEqual(layers(84, 93), [false, true, false], 'left elbow');
  assert.deepEqual(layers(202, 100), [false, false, true], 'right elbow');
  const cape = torso.children[0];
  if (!cape) assert.fail('missing cape');
  for (const tick of [89, 108, 116, 126, 134, 154, 165]) {
    draw(tick);
    for (const [arm, x] of [
      [left, 116],
      [right, 172],
    ] as const) {
      const point = cape.toLocal({ x, y: 108 }, arm.children[0]);
      assert.ok(inkIn(arm, x, 108));
      assert.ok(inkIn(torso, point.x, point.y), 'shoulder at ' + tick);
    }
  }
});

void test('the two knives that leave the wheel seat their original handles in the assistant’s moving hands', async (t) => {
  const { show, draw, seen } = await bigTop(t);
  show.start('LLRRX.LRL', -1, true);
  draw(87);
  assert.equal(seen('throwing knife').length, 6);
  const pair = seen('return knife');
  assert.equal(pair.length, 2);
  for (const tick of [115, 120, 131]) {
    draw(tick);
    const arms = seen('throwing arm');
    for (const [i, knife] of pair.entries()) {
      const arm = arms[i];
      if (!arm) assert.fail('Missing arm');
      const hand = show.view.toLocal({ x: i === 0 ? -74 : 80, y: -48 }, arm);
      const hilt = show.view.toLocal({ x: -74 / 0.346, y: 0 }, knife);
      assert.ok(Math.hypot(hand.x - hilt.x, hand.y - hilt.y) < 0.01);
    }
  }
  draw(188);
  assert.equal(seen('return knife').length, 0);
  assert.equal(seen('throwing knife').length, 6);
});

void test('the ringmaster grips two unbroken cords below the open wig without carrying painted strands above his head', async (t) => {
  const { show, draw, find, seen } = await bigTop(t);
  for (const side of [-1, 1] as const) {
    show.start('LLRRX.RX', side, true);
    const man = find('ringmaster');
    const wig = find('parachute wig');
    const hand = man.children[0],
      canopy = wig.children[0];
    if (!hand || !canopy) assert.fail('missing circus art');
    assert.equal(inkIn(man, 131, 81), false);
    for (const tick of [130, 139, 157, 178, 201, 219]) {
      draw(tick, 782, 295);
      const cords = seen('hair cord');
      assert.equal(cords.length, 2);
      for (const cord of cords) {
        const fist = hand.toLocal({ x: 0, y: 0 }, cord);
        const tip = canopy.toLocal({ x: 1, y: 0 }, cord);
        assert.ok(inkIn(man, fist.x, fist.y), 'lost grip at ' + tick);
        assert.ok(inkIn(wig, tip.x, tip.y), 'loose cord at ' + tick);
      }
    }
  }
});

void test('the two cannonballs meet separate live hits and the landing trail rises from the boots', async (t) => {
  const { show, draw, seen } = await bigTop(t);
  show.start('LLRRX.RX', -1);
  show.hit(341, 360, 55, undefined, 0);
  show.hit(298, 333, 60, undefined, 1);
  show.hit(327, 341, 64, undefined, 3);
  draw(48);
  assert.deepEqual(
    seen('cannonball').map((ball) => [ball.x, ball.y]),
    [[341, 360]],
  );
  draw(70);
  assert.deepEqual(
    seen('cannonball').map((ball) => [ball.x, ball.y]),
    [[298, 333]],
  );
  draw(221);
  const [slash] = seen('follow through');
  if (!slash) assert.fail('Missing impact');
  assert.ok(slash.y > 417 && slash.rotation < 0);
});
