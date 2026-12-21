import type { TestContext } from 'node:test';
import { CourtShow } from '../../src/view/footwork/court/show';
import { FOOTWORK_PICTURES } from '../../src/view/footwork/pictures';
import { theatre } from '../support/theatre';
import { shaderCanvas } from '../support/shader-canvas';

/** Pose a court from its authored joint sheet and inspect the same scene graph at any time. */
export async function theatreCourt(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 1152, 864);
  await Promise.all(FOOTWORK_PICTURES.map((path) => art.load(path)));
  const show = new CourtShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  const part = (name: string) => {
    const prop = show.view.getChildByLabel(name, true);
    if (!prop) throw new Error('Lost ' + name);
    return prop;
  };
  return { show, art, part };
}
