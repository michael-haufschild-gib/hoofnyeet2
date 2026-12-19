import type { TestContext } from 'node:test';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { MidwayMotion } from '../../src/view/scenery/midway/midway';
import {
  midwayPage,
  MIDWAY_FIT,
  type MidwayLevel,
} from '../../src/view/scenery/midway/pages';

/** Assemble a working machine on the shipped plate, or at its original design scale. */
export function midwayScene(t: TestContext, level: MidwayLevel, size = 1368) {
  const { width, height } = midwayPage(level);
  const plate = bitmapTexture(new FakeBitmap(size, (size * 2) / 3), 'place');
  const sheet = bitmapTexture(new FakeBitmap(width, height), 'parts');
  const rig = new MidwayMotion(level, plate, sheet);
  t.after(() => {
    if (!rig.view.destroyed) rig.view.destroy({ children: true });
    sheet.destroy(true);
    plate.destroy(true);
  });
  const find = (label: string, root = rig.view) => {
    const child = root.getChildByLabel(label, true);
    if (!child) throw new Error('Missing ' + label);
    return child;
  };
  const frame = (time: number) =>
    rig.frame(time, 3, MIDWAY_FIT[level].ridge, 0);
  return { rig, plate, sheet, frame, find };
}
