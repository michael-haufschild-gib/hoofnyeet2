import assert from 'node:assert/strict';
import test from 'node:test';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { marchingSheep } from '../combat/entrants';
import { Litter } from '../../src/view/arena/litter';
import type { flameMesh } from '../../src/view/fx/flame-mesh';
import { Plasma } from '../../src/view/fx/plasma';
import { Torches } from '../../src/view/gear/torches';
import { shaderCanvas } from '../support/shader-canvas';

void test('destroying one plasma bolt frees its buffers and shader while another can draw with the shared program', (t) => {
  shaderCanvas(t);
  const spent = new Plasma();
  const other = new Plasma();
  const buffers = [...spent.view.geometry.buffers];
  const program = spent.view.shader?.glProgram;
  const released: string[] = [];
  spent.view.shader?.once('destroy', () => released.push('spent'));
  other.view.shader?.once('destroy', () => released.push('other'));
  spent.view.destroy();
  assert.deepEqual(released, ['spent']);
  assert.deepEqual(
    buffers.map((b) => b.destroyed),
    [true, true, true],
  );
  other.draw({ x: 10, y: 50 }, { x: 75, y: 22 }, 66, 1, 1, 0, 1);
  assert.equal(other.view.visible, true);
  assert.equal(other.view.shader?.glProgram, program);
  other.view.destroy();
  assert.deepEqual(released, ['spent', 'other']);
});

function isTorch(
  child: Litter['view']['children'][number],
): child is ReturnType<typeof flameMesh> {
  return (
    child.label === 'rocket-flame-shader' &&
    'geometry' in child &&
    'shader' in child
  );
}

void test('torches retire one flame at a time and release the last shader and shared buffers with their layer', (t) => {
  shaderCanvas(t);
  const layer = new Litter().view;
  const torches = new Torches(layer);
  torches.hold(5, -50, -40, 30, 1);
  torches.hold(9, 50, -40, 25, 2);
  const [left, right] = layer.children.filter(isTorch);
  if (!left || !right) throw new Error('Both attackers need a flame');
  assert.equal(left.geometry, right.geometry);
  const released: string[] = [];
  const buffers = [...right.geometry.buffers];
  left.shader?.once('destroy', () => released.push('left'));
  right.shader?.once('destroy', () => released.push('right'));
  torches.update(3, new Set([9]));
  assert.deepEqual(released, ['left']);
  assert.deepEqual(
    buffers.map((b) => b.destroyed),
    [false, false, false],
  );
  assert.equal(right.destroyed, false);
  layer.destroy({ children: true });
  assert.deepEqual(released, ['left', 'right']);
  assert.equal(right.destroyed, true);
  assert.deepEqual(
    buffers.map((b) => b.destroyed),
    [true, true, true],
  );
});

void test('a sprung prize on the same ticket drops its live flame and helmet while the prize stays in flight', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  const actors = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(actors, floor, art);
  const s = createFury({ seed: 23 });
  s.muts = ['volatile'];
  const foe = marchingSheep(s, 0.03, 1);
  foe.actor = 'springChicken';
  foe.kind = 'spring';
  foe.hard = true;
  cast.update(s, 0, 0.01, 340);
  const flame = actors.children.find(isTorch);
  if (!flame) throw new Error('Missing flame on the chicken');
  assert.equal(actors.children.length, 3);
  foe.actor = 'bareEgg';
  foe.kind = 'pinata';
  foe.hard = false;
  cast.update(s, 0.01, 0.01, 340);
  const afterFlip = [flame.destroyed, actors.children.length];
  for (let i = 1; i <= 12; i++) cast.update(s, i / 12, 1 / 12, 340);
  assert.deepEqual(
    [afterFlip, actors.children.map((c) => c.label)],
    [[true, 2], ['bareEgg']],
  );
  cast.clear();
  actors.destroy({ children: true });
  floor.destroy({ children: true });
  art.dispose();
});
