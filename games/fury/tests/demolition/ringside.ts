import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import type { FuryCue } from '../../src/audio/cues';
import {
  DEMOLITION_GO,
  exposedSide,
  demolitionResult,
} from '../../src/sim/demolition';
import { furySim, type FuryAction } from '../../src/sim/def';
import { STEP } from '../../src/sim/tuning';
import type { ScrapRecord } from '../../src/view/demolition/board';
import { ScrapStage } from '../../src/view/demolition/stage';
import { PonyArt } from '../../src/view/pony/coats';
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
  open: 'ready' | 'entry' = 'ready',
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
    { rig: compiledPony(), pictures: new PonyArt(art, null), motion },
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
  if (open === 'ready') for (let i = 1; i < DEMOLITION_GO; i++) step();
  frame();
  return { ring, stage, root, cues, s, round, frame, step, strike, resize };
}

/** Look up a required scene element by its production label. */
export function yardElement(view: ScrapStage['view'], label: string) {
  const obj = view.getChildByLabel(label, true);
  if (!obj) assert.fail('Missing ' + label);
  return obj;
}
/** Read rendered bitmap lettering, including glyphs outside the DOM. */
export function readYardText(view: ScrapStage['view'], label: string) {
  const text = yardElement(view, label);
  if (!('text' in text) || typeof text.text !== 'string')
    assert.fail('Expected lettering');
  assert.equal(Reflect.get(text, 'renderPipeId'), 'bitmapText');
  return text.text;
}

/** Phone safe areas and desktop dimensions used for rotation checks. */
export const SCRAP_LAYOUTS = [
  [320, 480, 34, 0, 0],
  [390, 844, 34, 47, 0],
  [568, 320, 21, 0, 44],
  [844, 390, 21, 0, 47],
  [1280, 720, 0, 0, 0],
] as const;

type Ring = Awaited<ReturnType<typeof demolitionRing>>;

/** Land exposed-side kicks until the prop breaks. */
export function finishYard(r: Ring) {
  while (demolitionResult(r.round) === 'playing') r.strike();
  r.frame();
}

/** Run the real crossing, drawing only the final frame. */
export function advanceYard(r: Ring, ticks: number) {
  for (let i = 0; i < ticks; i++) r.step();
  r.frame();
}
