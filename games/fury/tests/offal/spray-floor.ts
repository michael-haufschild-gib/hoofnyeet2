import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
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

/** A real Gore floor with its draws, landing order and restore callbacks observed. */
export async function sprayFloor(t: TestContext, draw = 0.5) {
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
    return draw;
  });
  t.after(() => {
    if (root.live().length) gore.dispose();
    root.dispose();
    layer.destroy({ children: true });
    ground.destroy({ children: true });
  });
  return {
    art,
    layer,
    gore,
    roots,
    batches,
    colors,
    splat,
    stains,
    live: () => root.live(),
    restore: () => stains[0]?.redraw(plate),
    counts: () => [clears, rolls, batches.length],
  };
}
