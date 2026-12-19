import type { TestContext } from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import { Halftime } from '../../src/view/halftime/halftime';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { theatre } from '../support/theatre';

/** Real tick boundaries, atlas slicing and stage layout, with the same held poses as the session. */
export async function halftimeRail(t: TestContext, stop: number) {
  const s = chargedWave();
  s.stop = stop;
  marchingSheep(s, 10, -1);
  const art = theatre(t);
  await art.prepareCommon();
  await art.prepareStop(s.route, stop);
  const decor = new Litter().view;
  const stage = { decor, layout: standsLayout(320, 568) };
  const sounds: string[] = [];
  const show = new Halftime(stage, art, { play: (cue) => sounds.push(cue) });
  const play = (...actions: ('L' | 'R')[]) => {
    const cues = playButtons(s, ...actions);
    show.read(s, cues);
    show.pose(s.time);
    return cues;
  };
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) play();
  };
  t.after(() => {
    show.clear();
    decor.destroy({ children: true });
  });
  return { s, art, stage, show, play, advance, sounds };
}
