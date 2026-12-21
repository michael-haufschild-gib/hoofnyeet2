import type { TestContext } from 'node:test';
import { OfficeShow } from '../../src/view/footwork/office/show';
import { STUNT_SHEETS } from '../../src/view/footwork/pictures';
import { actorPath } from '../../src/view/players/program';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

/** The five Office commands in move-book order. */
export const officeCommands = [
  'LLXLL.LL',
  'LLXLL.RR',
  'LLXLL.LLR',
  'LLXLL.LRL',
  'LLXLL.RX',
] as const;

/** Exercise both the shipped and the reference resolutions on the same articulated stage. */
export async function officeStage(t: TestContext, cell: 224 | 288) {
  shaderCanvas(t);
  const art = theatre(t, cell * 4, cell * 3);
  await Promise.all([
    art.load(STUNT_SHEETS.LLXLL),
    art.load(actorPath('sheep')),
  ]);
  const show = new OfficeShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  return { show, art, texture: art.actor('sheep') };
}

/** Look up a named joint on the retained scene graph, including a hidden prop. */
export function officeProp(show: OfficeShow, name: string) {
  const part = show.view.getChildByLabel(name, true);
  if (!part) throw new Error('Missing office prop ' + name);
  return part;
}
