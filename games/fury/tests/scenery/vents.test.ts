import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import type { paintGrid } from '../../src/view/scenery/paint-grid';
import { Vents } from '../../src/view/scenery/vents/vents';

type Grid = ReturnType<typeof paintGrid>;
type Act = ConstructorParameters<typeof Vents>[0];

function stage(t: TestContext, scene: Act) {
  const w = scene === 'candy' ? 768 : 684;
  const paper = bitmapTexture(new FakeBitmap(w, (w * 2) / 3), 'test landscape');
  const act = new Vents(scene, paper);
  t.after(() => {
    if (!act.view.destroyed) act.view.destroy({ children: true });
    paper.destroy(true);
  });
  const piece = (label: Parameters<typeof paintGrid>[1]) => {
    const layer = act.view.children.find(
      (child): child is Grid => child.label === label && 'geometry' in child,
    );
    if (!layer) throw new Error('No painted ' + label);
    return layer;
  };
  return { act, piece, paper };
}

void test('a half resolution opera painting waits for travel and then poses the entire act on its own time', (t) => {
  const { act, piece } = stage(t, 'opera');
  act.frame(0.5, 0, 0.68, 0.6);
  assert.equal(act.view.visible, false);
  act.frame(0.73, 3, 0.68, 0.6);
  assert.equal(act.view.visible, true);
  assert.ok(Math.abs(act.view.alpha - 0.5) < 0.0001);
  assert.equal(act.view.scale.x, 0.5);
  const jets = piece('eruption').geometry.positions;
  const first = jets.slice();
  act.frame(67.91, 3, 0.62, 0.6);
  act.frame(0.73, 0, 0.68, 0.6);
  assert.deepEqual(jets, first);
});

void test('one spinning mint lands in all three mouths and shatters on its return', (t) => {
  const { act, piece } = stage(t, 'candy');
  const mint = piece('peppermint');
  const crumbs = piece('crumbs');
  const teeth = piece('candy-ovens').geometry.positions;
  const front = (4 * 19 + 9) * 2 + 1;
  act.frame(0.57, 3, 0.634, 0);
  assert.equal(mint.visible, false);
  const rest = teeth[front] ?? 0;
  const catches = [
    [1.48, 797],
    [2.58, 580],
    [4.02, 1028],
    [5.13, 797],
  ] as const;
  for (const [time, x] of catches) {
    act.frame(time, 3, 0.634, 0);
    assert.equal(mint.visible, true);
    assert.ok(Math.abs((mint.geometry.positions[48] ?? 0) - x) < 0.01);
  }
  act.frame(5.27, 3, 0.634, 0);
  assert.ok((teeth[front] ?? 0) > rest + 49);
  act.frame(5.33, 3, 0.634, 0);
  assert.equal(mint.visible, false);
  assert.equal(crumbs.visible, true);
  act.frame(6.32, 3, 0.634, 0);
  assert.equal(crumbs.visible, false);
});

void test('a compressed lane keeps sweets out of play without stopping the chimney pressure wave', (t) => {
  const { act, piece } = stage(t, 'candy');
  const stacks = piece('chimneys').geometry.positions;
  const cap = (7 * 2 + 3) * 2 + 1;
  act.frame(0.51, 0, 0.54, 0);
  const up = stacks[cap] ?? 0;
  act.frame(0.676, 0, 0.54, 0);
  assert.ok((stacks[cap] ?? 0) > up + 10);
  act.frame(1.53, 0, 0.54, 0);
  assert.equal(piece('peppermint').visible, false);
});

void test('the pig inhales through both nostrils and the first sneeze pitches the muzzle down', (t) => {
  const { act, piece } = stage(t, 'jurassic');
  const snout = piece('snout').geometry.positions;
  const left = (6 * 18 + 5) * 2 + 1;
  const right = (6 * 18 + 10) * 2 + 1;
  act.frame(1.41, 3, 0.54, 0);
  const up = snout.slice();
  act.frame(1.642, 3, 0.54, 0);
  assert.ok((snout[left] ?? 0) > (up[left] ?? 0) + 12);
  assert.ok((snout[right] ?? 0) > (up[right] ?? 0) + 12);
  assert.equal(snout[1], 279);
  const coals = piece('lava').geometry.positions;
  act.frame(1.9, 3, 0.54, 0);
  assert.ok((coals[10 * 16 + 6] ?? 0) < 883);
  assert.ok((coals[10 * 16 + 7] ?? 0) > 300);
  act.frame(2.81, 3, 0.54, 0);
  assert.equal(coals[8 * 16 + 7], coals[8 * 16 + 5]);
});

void test('the arpeggio reaches both organ ranks but avoids keys projected onto the fighting lane', (t) => {
  const { act, piece } = stage(t, 'opera');
  const pipes = piece('pipes').geometry.positions;
  const first = 19;
  const last = 15 * 40 + first;
  act.frame(0.23, 3, 0.66, 0);
  assert.ok(Math.abs((pipes[first] ?? 0) - 450.27) < 0.01);
  assert.ok(Math.abs((pipes[last] ?? 0) - 363) < 0.01);
  assert.equal(piece('keyboard').visible, true);
  act.frame(1.54, 3, 0.5, 0);
  assert.ok(Math.abs((pipes[first] ?? 0) - 472) < 0.01);
  assert.ok(Math.abs((pipes[last] ?? 0) - 341.68) < 0.01);
  assert.equal(piece('keyboard').visible, false);
});

void test('every vent keeps the same batched geometry on mirrored trips and leaves the painting intact on exit', (t) => {
  const { act, piece, paper } = stage(t, 'jurassic');
  const smoke = piece('steam');
  const grid = smoke.geometry;
  act.frame(2.17, 0, 0.63, 0);
  const cloud = grid.positions.slice();
  act.view.scale.x = -0.5;
  act.frame(5.76, 3, 0.53, 0);
  act.frame(2.17, 3, 0.63, 0);
  assert.equal(grid.batchMode, 'batch');
  assert.equal(grid, smoke.geometry);
  assert.deepEqual(grid.positions, cloud);
  act.view.destroy({ children: true });
  assert.equal(paper.destroyed, false);
});

void test('the strongest snort keeps the nose bridge open and ejects magma exactly at the moving lip', (t) => {
  const { act, piece } = stage(t, 'jurassic');
  const snout = piece('snout').geometry.positions;
  act.frame(4.78, 3, 0.54, 0);
  const seam = (8 * 18 + 7) * 2;
  assert.ok((snout[seam + 2] ?? 0) - (snout[seam] ?? 0) > 4);
  act.frame(5.02, 3, 0.54, 0);
  const lava = piece('magma');
  assert.equal(lava.visible, true);
  // This outlet falls inside the upper-left triangle of cell (10,5).
  const a = (5 * 18 + 10) * 2;
  const across = ((907 - 780) * 17) / 214 - 10;
  const down = ((350 - 279) * 14) / 170 - 5;
  for (const axis of [0, 1]) {
    const x = snout[a + axis] ?? 0;
    const y = snout[a + 2 + axis] ?? 0;
    const z = snout[a + 36 + axis] ?? 0;
    const expected = x * (1 - across - down) + y * across + z * down;
    assert.ok(
      Math.abs((lava.geometry.positions[axis] ?? 0) - expected) < 0.001,
    );
  }
});
