import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createScope } from '../../../../packages/core/src/index';
import {
  type GpuScope,
  type PassRegistry,
  type TargetSpec,
  unownedPass,
} from '../../../../packages/render/src/index';
import type { BakeHost } from '../../../../packages/rig-pixi/src/index';
import { Litter } from '../../src/view/arena/litter';
import { Gore } from '../../src/view/gore';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

type Draw = Parameters<BakeHost['renderer']['render']>[0];
type Stamp = Gore['stains']['view'];
type Target = ReturnType<GpuScope['target']>;
type GoreHost = ConstructorParameters<typeof Gore>[3];

async function floor(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 96, 96);
  await art.prepareCommon();
  const layer = new Litter().view;
  const ground = new Litter().view;
  const root = createScope('level');
  const plate = art.common('carnage/camera') as Target;
  const splat = art.common('carnage/splat') as Target;
  const roots = new Set<Draw['container']>();
  const batches: Stamp[][] = [];
  const colors: number[] = [];
  const stains: TargetSpec[] = [];
  let rolls = 0;
  let clears = 0;
  const target = (spec: TargetSpec) => {
    if (spec.label === 'gore:stains') {
      stains.push(spec);
      spec.redraw(plate);
      return plate;
    }
    return splat;
  };
  const render = (draw: Draw) => {
    assert.equal(draw.target, plate);
    roots.add(draw.container);
    if (draw.clear === true) {
      assert.equal(draw.container.children.length, 0);
      clears += 1;
      return;
    }
    assert.equal(draw.clear, false);
    const wet = draw.container.children.filter((s) => s.visible) as Stamp[];
    batches.push(wet);
    colors.push(...wet.map((stamp) => stamp.tint));
  };
  const use: PassRegistry['use'] = (pass, scope) =>
    scope.own(unownedPass(pass));
  const host = {
    renderer: { render },
    passes: { use },
    scope: () => ({
      child: () => Object.assign(root.child('gore'), { target }),
    }),
  };
  const gore = new Gore(layer, ground, art, host as unknown as GoreHost, () => {
    rolls += 1;
    return 0.5;
  });
  t.after(() => {
    if (root.live().length) gore.dispose();
    root.dispose();
    layer.destroy({ children: true });
    ground.destroy({ children: true });
  });
  return {
    gore,
    roots,
    batches,
    colors,
    splat,
    stains,
    root,
    restore: () => stains[0]?.redraw(plate),
    counts: () => [clears, rolls, batches.length],
  };
}

void test('overlapping blood stamps keep landing order, strip density and three rolls each in one draw', async (t) => {
  const { gore, batches, colors, counts, splat, stains } = await floor(t);
  const { view } = gore.stains;
  assert.deepEqual(
    stains.map(({ w, h }) => [w, h]),
    [[1800 * 1.1, 165]],
  );
  assert.deepEqual(
    [view.scale.x, view.x, view.y, view.alpha],
    [1 / 1.1, -900, -14, 0.88],
  );
  gore.stain(-861, 0, 1, 1);
  gore.stain(861, 0, 1, 1);
  gore.stains.flush();
  assert.deepEqual(counts(), [1, 0, 0]);
  gore.stain(860, 6, 0xc81e2e, 2);
  gore.stain(860, 6, 0x449933, 0.5);
  assert.deepEqual(counts(), [1, 6, 0]);
  gore.stains.flush();
  gore.stains.flush();
  assert.deepEqual(counts(), [1, 6, 1]);
  assert.deepEqual(colors, [0xc81e2e, 0x449933]);
  const first = batches[0]?.[0];
  if (!first) throw new Error('No blood landed');
  assert.equal(first.texture, splat);
  assert.deepEqual(
    [first.x, first.y, first.alpha, first.anchor.x, first.anchor.y],
    [1760 * 1.1, 22, 0.8, 0.5, 0.5],
  );
  assert.deepEqual(
    [first.scale.x, first.scale.y, first.rotation],
    [1.9, 1.4, 0],
  );
  gore.stain(-860, 12, 0xffcc00, 1);
  gore.stains.flush();
  assert.deepEqual(colors, [0xc81e2e, 0x449933, 0xffcc00]);
  assert.equal(batches[1]?.[0], first);
  assert.equal(first.x, 40 * 1.1);
});

void test('a full spray spills in order into bounded draws and releases every retained sprite on exit', async (t) => {
  const { gore, roots, batches, colors, root } = await floor(t);
  for (let i = 0; i < 321; i += 1) gore.stain(0, 12, i, 1);
  gore.stains.flush();
  assert.deepEqual(
    batches.map((b) => b.length),
    [...Array<number>(10).fill(32), 1],
  );
  assert.deepEqual(
    colors,
    Array.from({ length: 321 }, (_, i) => i),
  );
  const kept = new Set(batches.flat());
  assert.equal(kept.size, 32);
  assert.equal(roots.size, 2);
  gore.stain(0, 12, 7, 1);
  gore.dispose();
  gore.stains.flush();
  assert.equal(batches.length, 11);
  assert.equal([...kept].filter((s) => s.destroyed).length, 32);
  assert.deepEqual(
    [...roots].map((s) => s.destroyed),
    [true, true],
  );
  assert.deepEqual(root.live(), []);
});

void test('restoration clears pending blood without undoing travel and a new realm scrubs and recentres the strip', async (t) => {
  const { gore, restore, colors, counts } = await floor(t);
  gore.slide(17);
  gore.stain(0, 12, 1, 1);
  gore.stains.flush();
  gore.stain(0, 12, 2, 1);
  restore();
  gore.stains.flush();
  assert.equal(gore.stains.view.x, -917);
  assert.deepEqual(counts(), [2, 6, 1]);
  gore.stain(0, 12, 3, 1);
  gore.wipe();
  gore.stains.flush();
  assert.equal(gore.stains.view.x, -900);
  assert.deepEqual(counts(), [3, 9, 1]);
  gore.stain(0, 12, 4, 1);
  gore.stains.flush();
  assert.deepEqual(colors, [1, 4]);
});
