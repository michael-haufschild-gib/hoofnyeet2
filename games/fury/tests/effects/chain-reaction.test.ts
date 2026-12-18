import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FuryArt } from '../../src/view/art';
import { Litter } from '../../src/view/arena/litter';
import { Warhead } from '../../src/view/specials/warhead';
import { Fireball } from '../../src/view/specials/fireball';
import { LastLamb } from '../../src/view/specials/survivor';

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

void test('the scorched survivor gives a thumbs up and leaves his underwear overhead', (t) => {
  const { art, layer, part } = stage(t);
  const survivor = new LastLamb(layer, art);
  const body = part('medium rare');
  const thumb = part('thumb up');
  survivor.pose(0.235, 290);
  assert.equal(body.visible, false);
  survivor.pose(0.32, 290);
  assert.equal(body.visible, true);
  const dipped = thumb.rotation;
  survivor.pose(1.05, 290);
  assert.ok(body.y < -170);
  assert.ok(thumb.rotation > dipped + 1.6);
  const pants = part('scorched pants');
  assert.ok(pants.y < body.y - 40);
  survivor.pose(1.67, 290);
  assert.equal(body.visible, false);
  assert.equal(pants.visible, true);
  survivor.pose(1.9, 290);
  assert.equal(pants.visible, false);
});
