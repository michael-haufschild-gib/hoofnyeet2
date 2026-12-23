import assert from 'node:assert/strict';
import test from 'node:test';
import { PONY_BENT_LENGTH } from '../../src/rigs/pony';
import {
  DEMOLITION_FLIGHT,
  DEMOLITION_LIMIT,
  demolitionSide,
  demolitionSeam,
} from '../../src/sim/demolition';
import { LEG_SIZE } from '../../src/view/pony/pivots';
import { demolitionRing } from './ringside';

type Ring = Awaited<ReturnType<typeof demolitionRing>>;

function actor(r: Ring, name: string) {
  const obj = r.ring.view.getChildByLabel(name, true);
  if (!obj) assert.fail('Missing ' + name);
  return obj;
}

function toe(r: Ring, leg: string) {
  const bone = actor(r, leg);
  const length = bone.getChildByLabel('bentLeg')?.visible
    ? PONY_BENT_LENGTH
    : LEG_SIZE.height * (0.985 - LEG_SIZE.anchorY);
  return actor(r, 'workshop').toLocal({ x: length, y: -2.5 }, bone);
}

function planted(r: Ring) {
  const sparks = [actor(r, 'hoof sparks'), actor(r, 'yeet sparks')];
  for (const name of ['backLeg1', 'backLeg2']) {
    const tip = toe(r, name);
    const index = sparks.findIndex(
      (q) => q.visible && Math.hypot(q.x - tip.x, q.y - tip.y) < 0.1,
    );
    assert.ok(index >= 0, name + ' missed at ' + r.round.ticks);
    sparks.splice(index, 1);
  }
}

function launch(r: Ring) {
  const seam = demolitionSeam(r.round);
  const next = Math.floor(r.round.damage / seam + 1) * seam;
  while (r.round.damage < next && r.round.ticks < DEMOLITION_LIMIT) r.strike();
  assert.equal(r.round.jumpedAt, r.round.ticks);
  r.frame();
}

void test('the tail stays on the rump across the roof, passing through the centre at each turn', async (t) => {
  const r = await demolitionRing(t);
  const torso = actor(r, 'torso');
  const tail = actor(r, 'tail');
  const dock = () => torso.toLocal({ x: 16, y: -16 }, tail);
  for (let pass = 0; pass < 2; pass++) {
    launch(r);
    let last = dock();
    assert.ok(Math.abs(last.x + 47) < 0.01, String(last.x));
    for (let i = 1; i <= DEMOLITION_FLIGHT; i++) {
      r.step();
      r.frame();
      const root = dock();
      // Only the 1.2-unit breath of the painted belly moves past the root.
      assert.ok(root.y >= -17.01 && root.y <= -15.79, String(root.y));
      assert.ok(Math.abs(root.x - last.x) < 8, String(root.x - last.x));
      if (i === DEMOLITION_FLIGHT / 2) assert.ok(Math.abs(root.x) < 0.01);
      last = root;
    }
    assert.ok(Math.abs(last.x + 47) < 0.01, String(last.x));
  }
});

void test('a pair of taps plants both rear shoes in one moving panel and the only Buttercup stays put until it breaks', async (t) => {
  const r = await demolitionRing(t);
  const workshop = actor(r, 'workshop');
  assert.equal(
    workshop
      .getChildrenByLabel('torso', true)
      .filter((obj) => obj.children.length > 0).length,
    1,
  );
  const horse = actor(r, 'Buttercup');
  const home = horse.x;
  assert.ok(home < -185);
  r.step('L', { key: 'R', held: 'L' });
  const before = structuredClone(r.s);
  for (let n = 0; n <= 6; n++) {
    if (n) r.step();
    r.frame();
    if (!n) assert.deepEqual(r.s, before);
    assert.equal(horse.x, home);
    planted(r);
  }
  for (let n = 0; n < 90; n++) r.step();
  r.frame();
  assert.equal(horse.x, home);
  assert.ok(toe(r, 'backLeg2').y > -14);
});

void test('each broken panel sends the same Buttercup across once, with a planted kick on the roof in either direction', async (t) => {
  const r = await demolitionRing(t, 30);
  const horse = actor(r, 'Buttercup');
  const head = actor(r, 'head');
  for (let i = 0; i < 3; i++) {
    const home = horse.x;
    launch(r);
    assert.equal(horse.x, home);
    const land = demolitionSide(r.round);
    assert.equal(Math.sign(home), -land);
    for (let n = 1; n <= DEMOLITION_FLIGHT; n++) {
      if (n === Math.round(DEMOLITION_FLIGHT / 2)) r.step('L', 'R');
      else r.step();
      if (
        n % 4 &&
        n !== Math.round(DEMOLITION_FLIGHT / 2) &&
        n !== DEMOLITION_FLIGHT
      )
        continue;
      const x = horse.x;
      r.frame();
      assert.ok((horse.x - x) * land >= -0.01);
      if (n === Math.round(DEMOLITION_FLIGHT / 2)) {
        assert.ok(Math.abs(horse.x) < 8 && head.y < -174);
        assert.ok(actor(r, 'hoof sparks').y < -101);
        assert.equal(actor(r, 'HOOF double').visible, true);
        assert.equal(actor(r, 'YEET double').visible, true);
        planted(r);
        const held = head.getGlobalTransform();
        r.frame();
        assert.deepEqual(head.getGlobalTransform(), held);
      }
    }
    assert.equal(horse.x, -home);
    assert.equal(horse.scale.x, land);
    assert.equal(actor(r, 'Buttercup'), horse);
  }
});

void test('even a last-second launch lands through time up and keeps the clock stopped', async (t) => {
  const r = await demolitionRing(t);
  while (r.round.damage < demolitionSeam(r.round) - 2) r.strike();
  while (r.round.ticks < DEMOLITION_LIMIT - 1) r.step();
  r.step('L');
  assert.equal(r.round.jumpedAt, DEMOLITION_LIMIT);
  for (let n = 1; n <= DEMOLITION_FLIGHT; n++) {
    r.step();
    if (n === Math.round(DEMOLITION_FLIGHT / 2)) {
      r.frame();
      assert.ok(Math.abs(actor(r, 'Buttercup').x) < 8);
      assert.equal(actor(r, 'HOOF double').visible, false);
    }
  }
  r.frame();
  assert.equal(r.round.ticks, DEMOLITION_LIMIT);
  assert.ok(actor(r, 'Buttercup').x > 185);
});

void test('paired mashing plants the forefeet after a complete vault instead of hanging in an airborne split', async (t) => {
  const r = await demolitionRing(t, 90);
  launch(r);
  for (let i = 1; i <= DEMOLITION_FLIGHT; i++) {
    if (i % 9 === 0) r.step('L', 'R');
    else r.step();
    if (i % 3 === 0) r.frame();
  }
  planted(r);
  const front = Math.max(toe(r, 'frontLeg1').y, toe(r, 'frontLeg2').y);
  assert.ok(front >= -10 && front <= 3, 'front shoe ' + front);
});

void test('the cistern passes below the folded torso and the scoreboard stays clear on a short phone', async (t) => {
  const r = await demolitionRing(t, 90);
  r.resize(568, 320, 21, 0, 44);
  launch(r);
  const room = actor(r, 'workshop');
  const horse = actor(r, 'Buttercup');
  const header = actor(r, 'demolition board').getBounds();
  for (let i = 1; i <= DEMOLITION_FLIGHT; i++) {
    r.step();
    if (i % 2 === 0 || i === Math.round(DEMOLITION_FLIGHT / 2)) {
      r.frame();
      const box = horse.getBounds();
      assert.ok(box.minY > header.maxY);
      assert.ok(box.minX >= 44 && box.maxX <= 524);
      if (i === Math.round(DEMOLITION_FLIGHT / 2)) {
        const belly = room.toLocal({ x: 0, y: 37 }, actor(r, 'torso'));
        assert.ok(belly.y < -230, 'belly ' + belly.y);
      }
    }
  }
});
