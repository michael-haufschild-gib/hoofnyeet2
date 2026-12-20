import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import type { FuryArt } from '../../src/view/art';
import type { FinaleStage } from '../../src/view/footwork/end/theatre';
import { actorPath } from '../../src/view/players/program';
import type { paintGrid } from '../../src/view/scenery/paint-grid';
import { theatre } from '../support/theatre';

/** Use the actual projected stage and load only the props for the selected bill. */
export async function impactStage<T extends FinaleStage>(
  t: TestContext,
  Show: new (art: FuryArt) => T,
  props: readonly string[],
) {
  const art = theatre(t, 1152, 864);
  const paths = [
    ...props,
    actorPath('sheep'),
    '/art/carnage/brain.webp',
    '/art/carnage/heart.webp',
    '/art/carnage/tooth.webp',
    '/art/sprites/eye.webp',
    '/art/sprites/bone.webp',
  ];
  for (const path of paths) await art.load(path);
  const show = new Show(art);
  t.after(() => show.dispose());
  const draw = (age: number) => show.draw(age, 320, 341);
  const find = (label: string) => {
    const node = show.view.getChildByLabel(label, true);
    if (!node) throw new Error('Missing ' + label);
    return node;
  };
  const bodies = (label = 'launched guest') =>
    show.view.getChildrenByLabel(label, true).filter((n) => n.visible);
  const surface = (label: string) => {
    const part = show.view
      .getChildrenByLabel(label, true)
      .find((node): node is ReturnType<typeof paintGrid> => 'geometry' in node);
    if (!part) throw new Error('Missing ' + label);
    return part.geometry;
  };
  return { art, show, draw, find, bodies, surface };
}

/** Time the first frame of a scored hit from its sim tick. */
export function strikeMoment(code: FootCode, strike: number) {
  const blow = commandShow(code).strikes[strike];
  if (!blow) throw new Error('Missing contact');
  return blow.tick * STEP;
}

/** A hit must start at the real enemy, displace it, and reproduce that pose on a duplicate draw. */
export function assertImpactSeats(
  { show, draw, bodies, art }: Awaited<ReturnType<typeof impactStage>>,
  menu: readonly FootCode[],
) {
  let contacts = 0;
  for (const code of menu) {
    for (const side of [-1, 1] as const) {
      for (const [i, blow] of commandShow(code).strikes.entries()) {
        const at = blow.tick * STEP;
        const x = 160 - 107 * blow.side * side;
        show.start(code, side);
        show.hit(x, 243, 58, art.actor('sheep'), i);
        draw(at - STEP);
        assert.equal(bodies().length, 0, code);
        draw(at);
        const [guest] = bodies();
        if (!guest) throw new Error('Missed ' + code);
        const pos = () => guest.toGlobal({ x: 0, y: 0 });
        const initial = pos();
        assert.ok(Math.hypot(initial.x - x, initial.y - 243) < 0.001, code);
        draw(at + 0.16);
        const lifted = pos();
        assert.ok(Math.hypot(lifted.x - x, lifted.y - 243) > 7, code);
        draw(at + 0.16);
        assert.deepEqual(pos(), lifted, code);
        contacts++;
      }
    }
  }
  return contacts;
}
