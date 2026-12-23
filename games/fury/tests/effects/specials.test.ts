import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { redeemSpecial } from '../../src/sim/combat/charge';
import { specialReach, SPECIAL_TICKS } from '../../src/sim/combat/special';
import { furySim } from '../../src/sim/def';
import type { SpecialAttack } from '../../src/sim/types/special';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CONTACT_LANE } from '../../src/view/pony/strike';
import { laneDepth, laneRise } from '../../src/view/players/runway';
import { Aftershock } from '../../src/view/specials/aftershock';
import { BlackBelt } from '../../src/view/specials/black-belt';
import { SpecialGuard } from '../../src/view/specials/guard';

function rehearsal(t: TestContext) {
  const decor = new Litter().view;
  const fx = new Litter().view;
  const art = new FuryArt();
  const part = (name: string) => {
    const joint = decor.getChildByLabel(name, true);
    if (!joint) throw new Error('Missing part ' + name);
    return joint;
  };
  t.after(() => {
    fx.destroy({ children: true });
    decor.destroy({ children: true });
    art.dispose();
  });
  return { decor, fx, art, part };
}

const QUAKE: SpecialAttack = {
  id: 'quake',
  caught: [],
  startTick: 120,
  atHit: 20,
};

function chargedGuard(t: TestContext) {
  const { decor, art, part } = rehearsal(t);
  const shell = new SpecialGuard(decor, art);
  const s = furySim.create({ seed: 11 }, []);
  while (s.phase === 'intro') furySim.step(s, [], []);
  assert.equal(s.phase, 'wave');
  s.tally.hits = 20;
  s.tally.drawnSpecial = 'quake';
  return { shell, s, part };
}

void test('the gold wings cover the whole strike and its last 120 steps before folding away', (t) => {
  const { shell, s, part } = chargedGuard(t);
  const guard = part('arse guard');
  const plates = part('guard plates');
  assert.deepEqual([guard.visible, plates.visible], [false, false]);
  const arc = part('right guard');
  const wing = part('wingtip');
  const bad = [];
  const taps = { [-1]: -1, 1: -1 };
  for (let i = 0; i <= 204; i++) {
    furySim.step(s, i ? [] : ['S'], []);
    const y = -60 - i * 0.5;
    shell.pose(s, s.step, 9, y, taps);
    if (guard.visible !== i < 204 || plates.visible !== guard.visible)
      bad.push(i);
    if (i === 31) {
      assert.equal(guard.y, y);
      assert.equal(guard.x, 9);
      assert.ok(guard.scale.x >= 0.95);
      assert.ok(wing.rotation < 0.75);
    }
    if (i === 131) {
      const x = arc.x;
      shell.block(1, s.step);
      shell.pose(s, s.step, 9, y, taps);
      assert.ok(arc.x < x - 8);
      assert.ok(part('left guard').x < -x + 3);
    }
    if (i === 203) assert.ok(guard.scale.x < 0.6);
  }
  assert.deepEqual(bad, []);
});

void test('a paid second move holds both wings wide after the first second and folds on the last protected step', (t) => {
  const { shell, s, part } = chargedGuard(t);
  s.stop = 30;
  const guard = part('arse guard');
  const plates = part('guard plates');
  s.meter.scored = ['LLRR.LL'];
  s.meter.guard = {
    atHit: 20,
    untilTick: s.step + 120,
    footwork: { code: 'LLRR.RR', side: 1 },
  };
  assert.equal(redeemSpecial(s, s.meter.guard), true);
  assert.equal(s.meter.protectedUntil, s.step + 360);
  const taps = { [-1]: -1, 1: -1 };
  function width(age: number) {
    shell.pose(s, s.step + age, 9, -60, taps);
    assert.equal(guard.visible, true);
    assert.equal(plates.scale.x, guard.scale.x);
    return guard.scale.x;
  }
  assert.equal(width(0), 1);
  assert.ok(width(120) > 0.9);
  assert.ok(width(240) > 0.7);
  assert.ok(width(359) < 0.42);
  delete s.meter.guard;
  shell.pose(s, s.step + 360, 9, -60, taps);
  assert.equal(plates.visible, false);
  assert.equal(guard.visible, false);
});

void test('a fresh kick tucks only its own guard through contact, then both guards recover independently', (t) => {
  const { shell, s, part } = chargedGuard(t);
  furySim.step(s, ['S'], []);
  const left = part('left guard');
  const right = part('right guard');
  const start = s.step + 18;
  const taps = { [-1]: start, 1: -1 };
  function pose(age: number) {
    shell.pose(s, start + age, 0, -62, taps);
    return [left.x, right.x];
  }
  assert.deepEqual(pose(0), [-60, 80]);
  assert.deepEqual(pose(6), [-60, 80]);
  taps[1] = start + 11;
  assert.deepEqual(pose(11), [-70, 60]);
  assert.deepEqual(pose(16), [-80, 60]);
  assert.deepEqual(pose(27), [-80, 80]);
  taps[1] = start + 28;
  taps[-1] = start + 28;
  assert.deepEqual(pose(28), [-60, 60]);
  shell.block(1, start + 28);
  assert.deepEqual(pose(28), [-60, 46]);
  const plates = part('guard plates');
  const guard = part('arse guard');
  assert.equal(plates.zIndex, 6.5);
  assert.equal(guard.zIndex, CONTACT_LANE + 0.5);
  assert.equal(left.parent, plates);
  assert.equal(part('buttress').parent, guard);
  assert.deepEqual(
    [plates.x, plates.y, plates.scale.x],
    [guard.x, guard.y, guard.scale.x],
  );
});

void test('Assquake lands both cheeks on tick 39 then separates the sheep, door, sports page and toilet', (t) => {
  const { decor, art, part } = rehearsal(t);
  const act = new Aftershock(decor, art);
  act.seek(139, 290, QUAKE, true);
  const gold = part('the golden arse');
  const door = part('hinge');
  assert.ok(gold.y < -120);
  assert.ok(door.scale.x > 0);
  const tail = part('gilded tail').rotation;
  act.seek(159, 290, QUAKE, true);
  assert.equal(gold.y, 4);
  assert.ok(Math.abs(part('gilded tail').rotation - tail) > 0.15);
  assert.ok(door.scale.x < 0);
  assert.equal(part('basalt').visible, false);
  act.seek(178, 290, QUAKE, true);
  assert.equal(part('basalt').visible, true);
  assert.ok(part('reader').y < -105);
  assert.ok(part('gazette').x < -41);
  assert.ok(door.x > 31);
  act.seek(120 + SPECIAL_TICKS.quake, 290, undefined, true);
  const reader = part('reader');
  const seat = part('porcelain');
  assert.ok(reader.y < -220);
  assert.ok(seat.y > -160);
  assert.equal(gold.visible, true);
  act.seek(229, 290, undefined, true);
  assert.equal(gold.visible, false);
  assert.equal(part('aftershock').visible, true);
  assert.ok(reader.rotation < -2.8);
  act.seek(291, 290, undefined, true);
  assert.equal(part('aftershock').visible, false);
});

void test('the golden boots swing behind the cheeks around fixed hips through lift, impact and recoil', (t) => {
  const { decor, art, part } = rehearsal(t);
  const act = new Aftershock(decor, art);
  const cheeks = part('cheeks');
  const left = part('left stirrup');
  const right = part('right stirrup');
  const hips = cheeks.parent;
  if (!hips) throw new Error('Missing statue');
  assert.ok(hips.getChildIndex(left) < hips.getChildIndex(cheeks));
  assert.ok(hips.getChildIndex(right) < hips.getChildIndex(cheeks));
  const range = [];
  for (const tick of [126, 141, 153, 159, 170, 184]) {
    act.seek(tick, 310, QUAKE, true);
    const a = hips.toLocal(left.getGlobalPosition());
    const b = hips.toLocal(right.getGlobalPosition());
    assert.ok(Math.hypot(a.x + 70, a.y + 17) < 0.01);
    assert.ok(Math.hypot(b.x - 70, b.y + 17) < 0.01);
    assert.equal(left.rotation, -right.rotation);
    range.push(left.rotation);
  }
  assert.ok(Math.max(...range) - Math.min(...range) > 1.9);
});

void test('the occupied door covers the newspaper and the sheep until it pivots clear on its brass hinges', (t) => {
  const { decor, art, part } = rehearsal(t);
  const act = new Aftershock(decor, art);
  const booth = part('occupied');
  const door = part('hinge');
  const face = part('face');
  const paper = part('gazette');
  const seat = part('porcelain');
  for (const tick of [125, 132, 148, 154, 159, 166]) {
    act.seek(tick, 290, QUAKE, true);
    const pin = booth.toLocal(door.getGlobalPosition());
    assert.ok(Math.hypot(pin.x - 9, pin.y + 72) < 0.01);
    if (tick <= 148) {
      for (const inside of [paper, face, seat]) {
        const x = door.toLocal(inside.getGlobalPosition()).x;
        assert.ok(x > -60 && x < -30);
      }
    } else {
      assert.ok(door.toLocal(face.getGlobalPosition()).x > 40);
    }
  }
});

void test('Assquake keeps the same flight after skipped frames and clears flying props on death or a fresh move', (t) => {
  const { decor, art, part } = rehearsal(t);
  const act = new Aftershock(decor, art);
  const flight = () =>
    ['reader', 'porcelain', 'gilded tail', 'gazette', 'hinge'].map((name) => {
      const joint = part(name);
      return [joint.x, joint.y, joint.rotation];
    });
  for (let i = 120; i <= 198; i++) act.seek(i, 510, QUAKE, true);
  const full = flight();
  act.seek(199, 510, undefined, false);
  assert.equal(part('aftershock').visible, false);
  act.seek(120, 290, QUAKE, true);
  act.seek(198, 510, QUAKE, true);
  assert.deepEqual(flight(), full);
  act.seek(204, 510, { ...QUAKE, id: 'dung', startTick: 204 }, true);
  assert.equal(part('aftershock').visible, false);
  act.seek(205, 510, undefined, true);
  assert.equal(part('aftershock').visible, false);
});

void test('Dung Fu kicks both ways from the banked track and responds to each parry on its own side', (t) => {
  const stage = rehearsal(t);
  const { decor, fx, art, part } = stage;
  const duet = new BlackBelt(stage, art);
  const act = part('dung-fu');
  const cuts = fx.getChildByLabel('parries');
  if (!cuts) throw new Error('Missing parry arcs');
  assert.equal(cuts.children.length, 2);
  assert.equal(act.visible, false);
  duet.visible = true;
  const at = 0.25;
  const reach = specialReach('dung', at);
  duet.pose(at, reach, 290, 0, 1);
  assert.deepEqual(
    act.children.map((c) => c.scale.x),
    [-1, 1],
  );
  assert.deepEqual(
    cuts.children.map((c) => c.visible),
    [false, true],
  );
  const [left, right] = act.children;
  if (!left || !right) throw new Error('Both dancers need a lane');
  const depth = laneDepth(290, reach);
  assert.equal(left.y, -laneRise(depth));
  assert.equal(right.y, left.y);
  const rider = part('takeoff');
  assert.equal(part('Jimothy').x, reach - depth);
  assert.equal(rider.scale.x, 0.79);
  assert.equal(rider.x, reach - depth - 17 * rider.scale.x);
  assert.equal(part('stool dragon').visible, false);
  const pivot = part('high kick').rotation;
  const grip = part('corn').rotation;
  duet.pose(0.3, specialReach('dung', 0.3), 290, 1, 0);
  assert.ok(Math.abs(pivot - part('high kick').rotation) > 0.1);
  assert.ok(Math.abs(grip - part('corn').rotation) > 0.1);
  assert.deepEqual(
    cuts.children.map((c) => c.visible),
    [true, false],
  );
  duet.pose(0.35, specialReach('dung', 0.35), 290, 1, 1);
  assert.deepEqual(
    cuts.children.map((c) => c.visible),
    [true, true],
  );
  duet.visible = false;
  assert.deepEqual([act.visible, cuts.visible], [false, false]);
  assert.equal(decor.children.length, 1);
});

void test('the Dung Fu jaws stay hinged and the fire arc follows the parry through the return turn', (t) => {
  const stage = rehearsal(t);
  const duet = new BlackBelt(stage, stage.art);
  duet.visible = true;
  const read = (tick: number, parry: number) => {
    const u = tick / SPECIAL_TICKS.dung;
    duet.pose(u, specialReach('dung', u), 640, parry, 0);
    const mouth = { x: 0, y: 0 };
    assert.equal(duet.swallow(-1, mouth), true);
    const chin = stage.part('jut').getGlobalPosition();
    const cheek = stage.part('snarl').getGlobalPosition();
    assert.ok(Math.hypot(chin.x - cheek.x, chin.y - cheek.y) < 0.001);
    return {
      mouth,
      wheel: stage.part('fire wheel').x,
      facing: Math.sign(stage.part('snout').scale.x),
    };
  };
  for (const parry of [0, 1]) {
    const a = read(77, parry);
    const b = read(78, parry);
    assert.equal(b.facing, -a.facing);
    assert.ok(Math.hypot(b.mouth.x - a.mouth.x, b.mouth.y - a.mouth.y) < 9);
    assert.ok(Math.abs(b.wheel - a.wheel) < 6);
  }
});

void test('Dung Fu transfers both fighters to hinged jaws that carry the outer strike back home', (t) => {
  const stage = rehearsal(t);
  const { art, part } = stage;
  const duet = new BlackBelt(stage, art);
  duet.visible = true;
  duet.pose(0.48, specialReach('dung', 0.48), 640, 0, 0);
  assert.equal(part('sensei').visible, false);
  assert.equal(part('stool dragon').visible, true);
  const head = part('snout');
  const far = head.x;
  const tail = part('vertebra');
  const tip = tail.y;
  assert.ok(far > 210);
  duet.pose(0.74, specialReach('dung', 0.74), 640, 0, 0);
  assert.ok(head.x < far - 54);
  assert.ok(Math.abs(tip - tail.y) > 12);
  const hinge = part('jut');
  const mouth = hinge.rotation;
  duet.pose(0.74, specialReach('dung', 0.74), 640, 1, 0);
  assert.ok(Math.abs(mouth - hinge.rotation) > 0.25);
  assert.ok(part('hawk').scale.x > 1);
  assert.equal(part('dung-fu').children.length, 2);
});
