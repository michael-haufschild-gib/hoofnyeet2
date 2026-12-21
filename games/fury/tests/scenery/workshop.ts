import type { TestContext } from 'node:test';
import type { Litter } from '../../src/view/arena/litter';
import { Painting } from '../../src/view/scenery/painting';
import { bookScenery } from '../../src/view/scenery/booking';
import type { Venue } from '../../src/sim/content/venues';
import { venuePainting } from '../../src/view/players/program';
import { fitLayout } from '../../src/view/stage';
import { bitmapTexture } from '../../../../packages/render/src/index';
import { FakeBitmap } from '../../../../packages/testkit/src/index';
import { FuryArt } from '../../src/view/art';
import { MidwayMotion } from '../../src/view/scenery/midway/midway';
import {
  midwayPage,
  MIDWAY_FIT,
  type MidwayLevel,
} from '../../src/view/scenery/midway/pages';

/** Direct scene tests bypass the live crossing that books the cast before mounting the picture. */
export async function mountPainting(
  art: FuryArt,
  venue: Venue,
  fade = 0,
  plate = art.get(venuePainting(venue)),
) {
  await bookScenery(venue.level);
  return new Painting(plate, art, venue, fade);
}

/** Assemble a working machine on the shipped plate, or at its original design scale. */
export function midwayScene(t: TestContext, level: MidwayLevel, size = 1368) {
  const { width, height } = midwayPage(level);
  const plate = bitmapTexture(new FakeBitmap(size, (size * 2) / 3), 'place');
  const sheet = bitmapTexture(new FakeBitmap(width, height), 'parts');
  const art = new FuryArt();
  const rig = new MidwayMotion(level, plate, sheet, art);
  t.after(() => {
    if (!rig.view.destroyed) rig.view.destroy({ children: true });
    art.dispose();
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

/** Keep cast and painted scenery on the same horizon when testing a change of phone orientation. */
export function paintingCamera(
  scene: Pick<Painting, 'fit'>,
  world?: Litter['view'],
) {
  let span = 0;
  function fit(width: number, height: number) {
    const layout = fitLayout({
      width,
      height,
      safe: { top: 0, bottom: 0, left: 0, right: 0 },
      dpr: 2,
    });
    span = layout.span;
    world?.scale.set(layout.zoom);
    world?.position.set(layout.cx, layout.ground);
    scene.fit(width, layout.ground, layout.lane);
    return layout;
  }
  return {
    fit,
    get span() {
      return span;
    },
  };
}

/** Release test paintings that haven't already left through travel. */
export function hangPainting(t: TestContext, scene: Painting) {
  t.after(() => {
    if (!scene.view.destroyed)
      scene.view.destroy({ children: true, context: true });
  });
  const { fit } = paintingCamera(scene);
  fit(320, 568);
  return fit;
}
