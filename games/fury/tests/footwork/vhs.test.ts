import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { actorPath } from '../../src/view/players/program';
import { theatre } from '../support/theatre';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { VhsShow } from '../../src/view/footwork/vhs';

async function matinee(t: TestContext) {
  const art = theatre(t, 1152, 864);
  await art.load('/arcade/cast/stunt-vhs.webp');
  await art.load('/arcade/cast/gunner.webp');
  await art.load(actorPath('sheep'));
  const show = new VhsShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  const find = (label: string) => {
    const node = show.view.getChildByLabel(label, true);
    if (!node) assert.fail('No ' + label);
    return node;
  };
  const draw = (tick: number, w = 390, h = 531) => show.draw(tick * STEP, w, h);
  const seen = (label: string) =>
    show.view.getChildrenByLabel(label, true).filter((c) => c.visible);
  return { art, show, draw, find, seen };
}

void test('all five tapes land each scheduled practice target and clear the screen before the next bank', async (t) => {
  const { show, draw, seen } = await matinee(t);
  for (const code of [
    'LLXRR.LL',
    'LLXRR.RR',
    'LLXRR.LLR',
    'LLXRR.LRL',
    'LLXRR.RX',
  ] as const) {
    const score = commandShow(code);
    const label = code === 'LLXRR.RX' ? 'bullet impact' : 'film contact';
    for (const side of [-1, 1] as const) {
      show.start(code, side, true);
      for (const m of score.strikes) {
        draw(m.tick - 1);
        assert.equal(seen(label).length, 0, code);
        draw(m.tick);
        const hits = seen(label);
        assert.equal(hits.length, m.count, code);
        const lanes = new Set(hits.map((p) => Math.sign(p.x - 195)));
        assert.deepEqual(lanes, new Set(m.side ? [-side * m.side] : [-1, 1]));
      }
      assert.equal(draw(score.ticks + 72), false);
      assert.equal(show.view.visible, false);
    }
  }
});

void test('a missed first clap leaves two live split bodies at the supplied second-clap positions', async (t) => {
  const { art, show, draw, seen } = await matinee(t);
  show.start('LLXRR.LLR', 1);
  draw(40);
  assert.equal(seen('film contact').length, 0);
  const texture = art.actor('sheep');
  show.hit(270, 380, 71, texture, 1);
  show.hit(361, 340, 93, texture, 1);
  draw(91);
  assert.deepEqual(
    seen('film contact').map((p) => [p.x, p.y]),
    [
      [270, 380],
      [361, 340],
    ],
  );
  draw(108);
  const heads = seen('upper rushes'),
    legs = seen('lower rushes');
  assert.equal(heads.length, 2);
  assert.equal(legs.length, 2);
  assert.ok(heads.every((node, i) => node.y < (legs[i]?.y ?? 0)));
  show.stop();
  assert.equal(draw(91), false);
  assert.equal(seen('film contact').length, 0);
  assert.equal(seen('upper rushes').length, 0);
});

void test('the two halves of the clapper meet along the real hinge at each of three cuts', async (t) => {
  const { show, draw, find } = await matinee(t);
  show.start('LLXRR.LLR', -1, true);
  const stick = find('clap stick');
  for (const tick of [40, 91, 212]) {
    draw(tick - 12);
    assert.ok(stick.rotation < -0.29);
    draw(tick);
    assert.equal(stick.rotation, 0);
    const slate = find('slate');
    const hinge = show.view.toLocal({ x: 0, y: 0 }, stick);
    const jaw = show.view.toLocal({ x: 0, y: 0 }, slate);
    assert.ok(Math.hypot(hinge.x - jaw.x, hinge.y - jaw.y) < 0.01);
  }
});

void test('the lawyer hits both sides by the knot of his tie after the dummy serves the writ', async (t) => {
  const { show, draw, find, seen } = await matinee(t);
  show.start('LLXRR.LL', -1, true);
  draw(32);
  assert.equal(find('writ').visible, true);
  for (const step of [78, 185]) {
    draw(step);
    const lawyer = find('lawyer');
    const marks = seen('film contact');
    assert.ok(
      Math.abs(
        lawyer.x - marks.reduce((sum, m) => sum + m.x, 0) / marks.length,
      ) < 0.01,
    );
    const knot = find('tie knot');
    assert.ok(Math.hypot(knot.x - lawyer.x, knot.y - lawyer.y) < 0.01);
  }
});

void test('three drum detonations end with the seller in flight and a shower of banknotes', async (t) => {
  const { show, draw, find, seen } = await matinee(t);
  show.start('LLXRR.RR', 1, true);
  for (const tick of [48, 142, 207]) {
    draw(tick - 1);
    assert.equal(seen('barrel blast').length, 0);
    draw(tick);
    assert.equal(seen('barrel blast').length, 1);
  }
  const vendor = find('barrel seller');
  const y = vendor.y;
  draw(224);
  assert.ok(vendor.y < y - 80);
  assert.equal(seen('banknote').length, 12);
});

void test('the prom ewe catches the running teeth and holds the same socket through the final three hits', async (t) => {
  const { show, draw, find, seen } = await matinee(t);
  show.start('LLXRR.LRL', 1, true);
  draw(100);
  assert.equal(find('prom ewe').visible, false);
  for (const tick of [157, 169, 184, 212, 225]) {
    draw(tick, 840, 397);
    const hoof = show.view.toLocal({ x: 0, y: 0 }, find('prom ewe'));
    const tooth = show.view.toLocal({ x: 0, y: 0 }, find('saw teeth'));
    assert.ok(Math.hypot(hoof.x - tooth.x, hoof.y - tooth.y) < 0.01);
  }
  assert.equal(seen('film contact').length, 3);
});

void test('preempting the belt film drops the gunner and all prior victims before a fresh live showing', async (t) => {
  const { show, draw, seen, art } = await matinee(t);
  show.start('LLXRR.RX', 1);
  show.hit(57, 300, 96, art.actor('sheep'), 4);
  draw(175);
  assert.equal(seen('contact echo').length, 1);
  show.start('LLXRR.LRL', 1);
  draw(76);
  assert.equal(seen('contact echo').length, 0);
  assert.equal(seen('film contact').length, 0);
  show.hit(66, 111, 55, undefined, 2);
  draw(114);
  assert.equal(seen('film contact').length, 1);
  show.stop();
  show.hit(99, 207, 68, undefined, 1);
  show.start('LLXRR.LL', -1);
  draw(185);
  assert.equal(seen('film contact').length, 0);
});

void test('the salesman dodges the first two blasts and lands under his own last drum on a phone', async (t) => {
  const { show, draw, find, seen } = await matinee(t);
  const seller = find('barrel seller');
  show.start('LLXRR.RR', -1, true);
  for (const tick of [48, 142]) {
    draw(tick, 305, 504);
    assert.ok(seller.x < 105);
    assert.equal(seen('film contact').length, 2);
    assert.ok(seen('film contact').every((mark) => mark.x > 152.5));
  }
  draw(173, 305, 504);
  assert.ok(seller.y < 250);
  draw(207, 305, 504);
  const [impact] = seen('film contact');
  if (!impact) assert.fail('missing last barrel');
  assert.ok(Math.abs(seller.x - impact.x) < 0.01);
});

void test('the closing slate and the spinning chainsaw stay above Buttercup on a phone', async (t) => {
  const { show, draw, find, seen } = await matinee(t);
  show.start('LLXRR.LLR', -1, true);
  draw(212, 305, 504);
  assert.equal(seen('film contact').length, 3);
  assert.ok(seen('film contact').every((m) => m.y < 310));
  show.start('LLXRR.LRL', -1, true);
  for (const tick of [16, 87, 162, 189, 217, 225]) {
    draw(tick, 305, 504);
    const tip = show.view.toLocal({ x: 0, y: 0 }, find('saw teeth'));
    assert.ok(tip.y < 318, 'blade at ' + tick);
  }
  const [trail] = seen('follow through');
  if (!trail) assert.fail('missing spinning impact');
  const hoof = show.view.toLocal({ x: 0, y: 0 }, find('prom ewe'));
  assert.ok(Math.hypot(hoof.x - trail.x, hoof.y - trail.y) < 0.01);
});

void test('reversing the opening drum sends the long impact ray toward the outer edge on each side', async (t) => {
  const { show, draw, seen } = await matinee(t);
  for (const side of [-1, 1] as const) {
    show.start('LLXRR.RR', side, true);
    draw(51, 305, 504);
    const rays = seen('film contact').map((m) => Math.sign(m.scale.x));
    assert.deepEqual(rays, [-side, -side]);
  }
});
