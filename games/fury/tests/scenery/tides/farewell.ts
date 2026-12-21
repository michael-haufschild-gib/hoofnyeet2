import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { standardRoute } from '../../../src/sim/content/realms';
import { venueAt } from '../../../src/sim/content/venues';
import { KNOCKOUT_TIME, STEP } from '../../../src/sim/tuning';
import { Litter } from '../../../src/view/arena/litter';
import { Milepost } from '../../../src/view/arena/milepost';
import { SafetySign } from '../../../src/view/arena/sign';
import type { FuryArt } from '../../../src/view/art';
import { PonyView } from '../../../src/view/pony-view';
import type { Layout } from '../../../src/view/stage';
import { bossBout } from '../../combat/late-cast';
import { letteringCanvas } from '../../support/lettering';

/** Mount the boards, the full hat tower and Rampage wings on one knockout clock. */
export async function eggFarewell(t: TestContext, art: FuryArt, aim: -1 | 1) {
  letteringCanvas(t);
  const venue = venueAt(standardRoute(), 30);
  const { s } = bossBout(30, 71933, 4523, ['helmet', 'wig', 'spikes']);
  s.phase = 'clear';
  s.since = s.time;
  s.tally.style = s.checkpoint.tally.style = 30;
  s.pony.aim = s.pony.lastKick.side = aim;
  s.meter.until = s.time + 4;
  await art.prepareCommon();
  await art.prepareStop(s.route, s.stop, s.perks);
  const world = new Litter().view;
  const pony = new PonyView(art);
  const mark = new Milepost();
  const sign = new SafetySign();
  world.addChild(mark.view, pony.view);
  t.after(() => {
    world.destroy({ children: true, context: true, style: true });
    sign.view.destroy({ children: true, context: true, style: true });
    pony.shadow.destroy({ context: true });
  });
  const gear = ['head', 'hats', 'pony:front', 'pony:back'].map((name) => {
    const part = pony.view.getChildByLabel(name, true);
    if (!part) assert.fail('Missing ' + name);
    return part;
  });
  function pose(at: number, layout: Layout) {
    world.position.set(layout.cx, layout.ground);
    world.scale.set(layout.zoom);
    s.step = Math.round(s.since / STEP) + at;
    s.time = s.since + at * STEP;
    pony.update(s, s.time, STEP, layout.zoom);
    if (at === 0) mark.clear();
    if (at === Math.round(KNOCKOUT_TIME / STEP))
      mark.raise(venue.title, 319, 400);
    mark.update(STEP, 0, layout);
    sign.update(s.time, 0, layout);
  }
  return { s, mark, sign, gear, pose };
}

/** Check both contact and recoil against the actual foreground, even on a turn. */
export function assertEggPocket(
  actors: Awaited<ReturnType<typeof eggFarewell>>,
  layout: Layout,
  b: ReturnType<Litter['view']['getBounds']>,
  where: string,
) {
  const { board, sky, lane, cx, zoom } = layout;
  const top = Math.max(board.bottom, sky.bottom);
  assert.ok(b.minY >= top && b.maxY <= lane, where);
  if (!layout.portrait) {
    assert.ok(b.minX >= cx + sky.gap && b.maxX <= board.right, where);
    return;
  }
  const left = actors.sign.view.children[1]?.getBounds();
  const right = actors.mark.view.children[1]?.getBounds();
  assert.equal(actors.mark.up, true);
  if (!left || !right) assert.fail('Missing road signs');
  assert.ok(b.minX > left.maxX && b.maxX < right.minX, 'sign ' + where);
  const middle = cx + (actors.s.pony.aim === 1 ? 34 : -50) * zoom;
  assert.ok(
    b.minX >= middle - 41 * zoom && b.maxX <= middle + 41 * zoom,
    where,
  );
  assert.ok(b.minY >= top + 3 * zoom && b.maxY <= top + 53 * zoom, where);
  for (const actor of actors.gear) {
    const p = actor.getBounds();
    assert.ok(
      b.maxY < p.minY || b.maxX < p.minX || b.minX > p.maxX,
      actor.label + ' ' + where,
    );
  }
}
