import type { TestContext } from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import type { FuryCue } from '../../src/audio/cues';
import { exposedSide } from '../../src/sim/demolition';
import { furySim, type FuryAction } from '../../src/sim/def';
import { STEP } from '../../src/sim/tuning';
import type { ScrapRecord } from '../../src/view/demolition/board';
import { ScrapStage } from '../../src/view/demolition/stage';
import { fitLayout } from '../../src/view/stage';
import { playButtons } from '../combat/entrants';
import { compiledPony } from '../rigs/compiled-pony';
import { theatre } from '../support/theatre';
import { letteringCanvas } from '../support/lettering';

/** A real paid crossing, one active plate and the level's three Pixi roots. */
export async function demolitionRing(
  t: TestContext,
  level = 15,
  previous: ScrapRecord = null,
  motion: 'full' | 'reduced' = 'full',
) {
  letteringCanvas(t);
  const art = theatre(t);
  const s = furySim.create({ seed: 77 }, []);
  s.stop = level - 1;
  s.phase = 'travel';
  s.since = STEP - 1.8;
  await art.prepareStop(s.route, s.stop);
  await art.prepareStop(s.route, level, undefined, 'travel');
  await art.prepareCommon(s);
  playButtons(s);
  const round = s.demolition;
  if (!round) throw new Error('expected a milestone');
  const stage = {
    scene: new Litter().view,
    fight: new Litter().view,
    screen: new Litter().view,
  };
  const root = new Litter().view;
  root.addChild(stage.scene, stage.fight, stage.screen);
  const cues: FuryCue[] = [];
  const ring = new ScrapStage(
    stage,
    art,
    { rig: compiledPony(), motion },
    { play: (cue) => cues.push(cue) },
    s,
    previous,
  );
  t.after(() => {
    ring.dispose();
    root.destroy({ children: true, context: true });
  });
  let layout = fitLayout({
    width: 320,
    height: 568,
    dpr: 2,
    safe: { left: 0, right: 0, top: 0, bottom: 0 },
  });
  const frame = (dt = 0) => ring.draw(s, layout, dt, []);
  const resize = (
    width: number,
    height: number,
    bottom = 0,
    top = 0,
    side = 0,
  ) => {
    layout = fitLayout({
      width,
      height,
      dpr: 2,
      safe: { left: side, right: side, top, bottom },
    });
    frame();
    return layout;
  };
  const step = (...actions: FuryAction[]) => {
    const events = playButtons(s, ...actions);
    if (s.demolition) ring.read(s, events);
    return events;
  };
  const strike = () => {
    while (round.ticks % 15) step();
    step(exposedSide(round) === -1 ? 'L' : 'R');
  };
  ring.read(s, []);
  frame();
  return { ring, stage, root, cues, s, round, frame, step, strike, resize };
}
