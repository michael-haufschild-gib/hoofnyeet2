import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FuryArt } from '../../src/view/art';
import { Litter } from '../../src/view/arena/litter';
import { Warhead } from '../../src/view/specials/warhead';
import { Fireball } from '../../src/view/specials/fireball';
import { LastLamb } from '../../src/view/specials/survivor';
import { solveSocket } from '../../../../packages/rig/src/index';
import { standsLayout } from '../controls/stand-fixture';
import { ponyRing } from '../rigs/pony-ring';

function isFace(
  node: Litter['view']['children'][number],
): node is Fireball['face'] {
  return node.label === 'mushroom laugh' && 'geometry' in node;
}

function stage(t: TestContext) {
  const art = new FuryArt();
  const layer = new Litter().view;
  const part = (label: string) => {
    const node = layer.getChildByLabel(label, true);
    if (!node) throw new Error('Missing daylight on ' + label);
    return node;
  };
  t.after(() => {
    layer.destroy({ children: true });
    art.dispose();
  });
  return { art, layer, part };
}

void test('the warhead drops from takeoff, settles under the dive and disappears on the landing tick', (t) => {
  const { art, layer, part } = stage(t);
  const act = new Warhead(layer, layer, art);
  const bomb = part('warhead');
  const ember = part('comet');
  assert.equal(bomb.visible, false);
  act.pose(30, 9, -174);
  const phase = ember.rotation;
  assert.equal(bomb.visible, true);
  assert.ok(bomb.y < -88);
  act.pose(87, -3, -196);
  assert.ok(bomb.y > -55 && bomb.y < -46);
  assert.ok(ember.rotation > phase + 6);
  assert.equal(part('somersault sparks').y, -196);
  act.pose(109, 0, -66);
  assert.ok(bomb.y > -28);
  act.pose(110, 0, -49);
  assert.equal(bomb.visible, false);
  assert.equal(part('somersault sparks').visible, false);
  act.pose(121, 0, -49);
  assert.equal(part('ground target').visible, false);
});

void test('the fire reaches the cap before the face billows and releases its buffers on a restart', (t) => {
  const { art, layer, part } = stage(t);
  const fire = new Fireball(layer, art);
  const face = fire.view.children.find(isFace);
  if (!face) throw new Error('The mouth needs a deforming mesh');
  const column = part('fire column');
  fire.pose(-0.01, 290, 360);
  assert.equal(fire.view.visible, false);
  fire.pose(0, 290, 360);
  assert.equal(fire.view.visible, true);
  assert.equal(face.visible, false);
  const startHeight = column.height;
  fire.pose(0.4, 290, 360);
  assert.equal(face.visible, true);
  assert.ok(face.y < -190 && face.y > -310);
  assert.ok(column.height > startHeight + 310);
  assert.equal(face.batched, true);
  const { geometry } = face;
  const vertices = geometry.getBuffer('aPosition');
  const at = new Float32Array(vertices.data);
  const buffers = [...geometry.buffers];
  fire.pose(0.68, 290, 360);
  assert.notDeepEqual(vertices.data, at);
  fire.pose(0.4, 290, 360);
  assert.deepEqual(vertices.data, at);
  fire.pose(1.76, 290, 360);
  assert.equal(fire.view.visible, false);
  fire.view.destroy({ children: true });
  assert.ok(buffers.every((buffer) => buffer.destroyed));
});

function fallout(t: TestContext) {
  const { art, layer, part } = stage(t);
  const ring = ponyRing(t);
  const survivor = new LastLamb(layer, layer, art);
  const tall = standsLayout(320, 568);
  const wide = standsLayout(568, 320);
  const pose = (age: number, layout = tall) =>
    survivor.pose(age, layout, ring.pony);
  return { ...ring, survivor, part, pose, wide };
}

void test('the scorched survivor gives a thumbs up and leaves his underwear overhead', (t) => {
  const { part, pose } = fallout(t);
  const body = part('medium rare');
  const thumb = part('thumb up');
  pose(0.235);
  assert.equal(body.visible, false);
  pose(0.32);
  assert.equal(body.visible, true);
  const dipped = thumb.rotation;
  pose(1.05);
  assert.ok(body.y < -170);
  assert.ok(thumb.rotation > dipped + 1.6);
  const pants = part('scorched pants');
  assert.ok(pants.y < body.y - 40);
  pose(1.67);
  assert.equal(body.visible, false);
  assert.equal(pants.visible, true);
  pose(1.9);
  assert.equal(pants.visible, false);
});

void test('two kicks between frames lift the soot higher, leave the falling pants alone and earn a faceful on return', (t) => {
  const { survivor, pose, part, wide } = fallout(t);
  const body = part('medium rare');
  const pants = part('scorched pants');
  pose(1);
  const idle = body.y;
  const falling = [pants.x, pants.y, pants.rotation];
  survivor.punt(0.8, -1);
  pose(1);
  const one = body.y;
  assert.ok(one < idle - 40);
  survivor.punt(0.8, 1);
  pose(1);
  assert.ok(body.y < one - 25);
  assert.deepEqual([pants.x, pants.y, pants.rotation], falling);
  pose(1, wide);
  assert.ok(body.y < idle - 28);
  const held = body.y;
  pose(1, wide);
  assert.equal(body.y, held);
  pose(1.72);
  assert.equal(body.visible, true);
  const head = part('dazed').getGlobalTransform();
  assert.ok(Math.hypot(head.tx - pants.x, head.ty - pants.y) < 3);
  pose(1.88);
  assert.ok(body.x > 290);
  assert.ok(pants.x > 290);
  pose(1.9);
  assert.equal(body.visible, false);
  assert.equal(pants.visible, false);
  survivor.reset();
  pose(1);
  assert.equal(body.y, idle);
  assert.deepEqual([pants.x, pants.y, pants.rotation], falling);
});

void test('the waistband grips the live hat socket through both turns, a phone rotation and a kicked head tilt', (t) => {
  const { pose, part, pony, step, draw, wide } = fallout(t);
  const pin = new Float64Array(6);
  const pants = part('scorched pants');
  const facings = new Set<number>();
  for (let i = 0; i < 24; i++) {
    if (i % 7 === 0) step(i % 2 ? 'R' : 'L');
    else step();
    draw();
    pose(1.25 + i / 120, i < 12 ? undefined : wide);
    solveSocket(pony.rig, pony.pose, 'hats', pin);
    const facing = pony.view.scale.x;
    facings.add(facing);
    assert.equal(pants.visible, true);
    assert.equal(pants.x, facing * (pin[4] ?? 0));
    assert.equal(pants.y, pin[5]);
    assert.ok(pants.zIndex > pony.view.zIndex);
  }
  assert.deepEqual(facings, new Set([-1, 1]));
});

void test('an extra kick puts the lamb beside the landscape AUTO board even on the way down', (t) => {
  const { pose, part, survivor, wide } = fallout(t);
  const face = part('dazed');
  const pants = part('scorched pants');
  const edge = (wide.board.weaponStart - wide.cx) / wide.zoom;
  const air = (wide.ground - wide.board.bottom) / wide.zoom;
  const blocked: number[] = [];
  let above = 0;
  for (let tick = 1; tick <= 225; tick++) {
    const age = tick / 120;
    if (tick % 60 === 0) survivor.punt(age, -1);
    pose(age, wide);
    if (!pants.visible) continue;
    const chin = face.getGlobalTransform();
    if (-chin.ty > air) {
      above++;
      if (chin.tx > edge) blocked.push(tick);
    }
    if (-pants.y > air && pants.x > edge) blocked.push(tick);
  }
  assert.ok(above > 15);
  assert.deepEqual(blocked, []);
});

void test('the next takeoff clears a pair of airborne pants and ignores swings outside the flight', (t) => {
  const { pose, part, survivor } = fallout(t);
  const body = part('medium rare');
  const pants = part('scorched pants');
  pose(0.61);
  const first = [body.y, pants.x, pants.y];
  survivor.punt(1, 1);
  pose(1.7);
  assert.equal(body.visible, true);
  survivor.reset();
  assert.equal(pants.visible, false);
  assert.equal(body.visible, false);
  survivor.punt(-0.01, -1);
  survivor.punt(0.17, 1);
  pose(0.61);
  assert.deepEqual([body.y, pants.x, pants.y], first);
  survivor.punt(1.61, -1);
  pose(1.7);
  assert.equal(body.visible, false);
});
