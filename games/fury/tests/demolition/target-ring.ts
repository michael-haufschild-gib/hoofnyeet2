import type { TestContext } from 'node:test';
import { theatre } from '../support/theatre';
import { scrapSheet } from '../../src/view/players/program';
import {
  DEMOLITION_GO,
  workshopTick,
  demolitionAt,
  exposedSide,
  stepDemolition,
} from '../../src/sim/demolition';
import { blankFury } from '../../src/sim/fresh';
import { STEP } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { ScrapTarget } from '../../src/view/demolition/target';

/** Use the real bonus step and six cells of one inert atlas, without a renderer. */
export async function scrapRing(
  t: TestContext,
  level: number,
  art = theatre(t, 864, 576),
) {
  const round = demolitionAt(level);
  if (!round) throw new Error('Expected a milestone');
  const s = blankFury({ seed: 11 });
  s.stop = level;
  s.phase = 'demolition';
  s.demolition = round;
  const id = round.target;
  await art.load(scrapSheet(id));
  const cells = Array.from({ length: 6 }, (_, i) => art.scrap(id, i));
  const target = new ScrapTarget(art, round);
  t.after(() => target.dispose());
  const elapsed = () => workshopTick(s.step);
  const step = (...buttons: Side[]) => {
    s.step++;
    s.time = s.step * STEP;
    s.inbox.push(...buttons);
    stepDemolition(s, round);
    for (const event of s.events)
      if (event.type === 'kick') target.hit(elapsed(), event);
    s.events.length = 0;
    target.pose(elapsed());
  };
  const strike = () => {
    while (elapsed() % 15) step();
    step(exposedSide(round));
  };
  for (let i = 1; i < DEMOLITION_GO; i++) step();
  target.pose(0);
  return { elapsed, round, target, cells, step, strike };
}
