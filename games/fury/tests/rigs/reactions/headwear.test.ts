import assert from 'node:assert/strict';
import test from 'node:test';
import { startRampage } from '../../../src/sim/combat/slay';
import { createFury } from '../../../src/sim/sim';
import { STEP } from '../../../src/sim/tuning';
import type { FittedBrim } from '../../../src/view/outfit/brims';
import { findPerformer } from '../../headliners/rehearsal';
import { isPaintedSprite } from '../../support/theatre';
import { ponyRing } from '../pony-ring';

type Part = ReturnType<typeof findPerformer>;
type Cloth = Part &
  Pick<
    FittedBrim,
    'vertices' | 'geometry' | 'texture' | 'batched' | 'autoUpdate'
  >;

function isCloth(part: Part): part is Cloth {
  return 'geometry' in part && 'vertices' in part && 'autoUpdate' in part;
}

// Follow the two painted edges of the central opening in the 384 × 304 bun.
function gap(hat: Cloth) {
  const { uvs } = hat.geometry;
  const edges: number[] = [];
  for (let i = 0; i < uvs.length; i += 2) {
    const u = uvs[i] ?? 0;
    const v = uvs[i + 1] ?? 0;
    if (Math.abs(u - 0.51) < 0.025 && v > 0.7 && v < 0.99)
      edges.push((hat.vertices[i + 1] ?? 0) / hat.texture.height);
  }
  assert.equal(edges.length, 2);
  return Math.max(...edges) - Math.min(...edges);
}

void test('the bun closes over the last part of the drop and casts a shadow only as it meets the visor', (t) => {
  const { pony, state, draw } = ponyRing(t);
  const shade = findPerformer(pony.view, 'brim shadow');
  const mount = findPerformer(pony.view, 'hats');
  const tower = mount.children[0];
  if (!tower) assert.fail('Missing rack');
  const advance = (tick: number) => {
    state.step = tick;
    state.time = tick * STEP;
    draw();
  };
  state.tally.style = 3;
  advance(0);
  const hat = tower.children[0];
  if (!hat || !isCloth(hat)) assert.fail('Expected a shaped bun');
  const open = gap(hat);
  assert.ok(open > 0.2);
  advance(48);
  assert.equal(gap(hat), open);
  assert.equal(shade.visible, false);
  advance(56);
  const middle = gap(hat);
  assert.ok(middle > 0.05 && middle < open);
  assert.ok(shade.visible && shade.alpha > 0 && shade.alpha < 1);
  advance(67);
  const closed = gap(hat);
  assert.ok(closed > 0 && closed < 0.03);
  assert.equal(shade.alpha, 1);
  advance(120);
  assert.equal(gap(hat), closed);
  const head = findPerformer(pony.view, 'head');
  const seat = head.toLocal({ x: 0, y: 0 }, mount);
  assert.equal(hat.y, 0);
  assert.ok(Math.hypot(seat.x - 4.5, seat.y + 27) < 0.0001);
  assert.ok(hat.rotation < -0.1 && hat.rotation > -0.2);
  assert.equal(hat.autoUpdate, false);
  state.tally.style = 0;
  advance(121);
  assert.deepEqual(
    [tower.children.length, shade.visible, hat.destroyed],
    [0, false, true],
  );
});

void test('both Rampage turns keep the painted ear on the exact face pixels and the steel crest in front of the stack', (t) => {
  const s = createFury({ seed: 34 });
  s.tally.style = 3;
  s.phase = 'wave';
  const { pony, draw, step } = ponyRing(t, s);
  const head = findPerformer(pony.view, 'head');
  const ear = findPerformer(head, 'near ear');
  const mount = findPerformer(pony.view, 'hats');
  const fringe = findPerformer(head, 'fringe');
  if (!isCloth(ear)) assert.fail('Missing painted ear');
  assert.equal(ear.visible, false);
  const layer = mount.parentRenderLayer;
  if (!layer) assert.fail('Missing hat layer');
  assert.equal(mount.parent, head.parent);
  assert.ok(head.getChildIndex(layer) < head.getChildIndex(ear));
  assert.ok(head.getChildIndex(ear) < head.getChildIndex(fringe));
  startRampage(s, 7);
  const turns = [];
  for (const side of ['R', 'L'] as const) {
    step(side);
    draw();
    turns.push(pony.view.scale.x);
    const face = findPerformer(head, 'face:shades');
    if (!isPaintedSprite(face)) assert.fail('Missing Rampage face');
    assert.equal(face.visible, true);
    assert.equal(ear.visible, true);
    assert.equal(ear.texture, face.texture);
    for (let i = 0; i < ear.vertices.length; i += 2) {
      const u = ear.geometry.uvs[i] ?? 0;
      const v = ear.geometry.uvs[i + 1] ?? 0;
      const src = face.toGlobal({
        x: (u - face.anchor.x) * face.texture.width,
        y: (v - face.anchor.y) * face.texture.height,
      });
      const dst = ear.toGlobal({
        x: ear.vertices[i] ?? 0,
        y: ear.vertices[i + 1] ?? 0,
      });
      assert.ok(Math.hypot(dst.x - src.x, dst.y - src.y) < 0.0001);
    }
    for (let i = 0; i < 16; i++) step();
  }
  assert.deepEqual(turns, [-1, 1]);
  s.perks = ['helmet'];
  s.pony.helmet = true;
  draw();
  const cap = findPerformer(fringe, 'helmet');
  assert.equal(cap.visible, true);
  const seat = head.toLocal({ x: 0, y: 0 }, mount);
  assert.ok(Math.hypot(seat.x + 1.5, seat.y + 29.5) < 0.0001);
  assert.equal(mount.children[0]?.y, -11);
  s.tally.style = 0;
  draw();
  assert.equal(ear.visible, false);
});

void test('all ten restored hats batch and release their geometry with the pony without freeing shared pictures', (t) => {
  const s = createFury({ seed: 35 });
  s.tally.style = 30;
  const { pony } = ponyRing(t, s);
  const mount = findPerformer(pony.view, 'hats');
  const rack = mount.children[0];
  if (!rack) assert.fail('Missing hat rack');
  assert.equal(rack.children.length, 10);
  const pieces = [...rack.children, findPerformer(pony.view, 'near ear')];
  const shaped = pieces.filter(isCloth);
  assert.equal(shaped.length, 8);
  const buffers = shaped.flatMap((mesh) => mesh.geometry.buffers);
  const pictures = shaped.map((mesh) => mesh.texture);
  for (const mesh of shaped) {
    assert.equal(mesh.batched, true);
    assert.equal(mesh.autoUpdate, false);
  }
  assert.equal(buffers.filter((b) => b.destroyed).length, 0);
  pony.view.destroy({ children: true });
  assert.equal(buffers.filter((b) => b.destroyed).length, 24);
  assert.equal(pictures.filter((p) => p.destroyed).length, 0);
  assert.equal(mount.parentRenderLayer, null);
});
