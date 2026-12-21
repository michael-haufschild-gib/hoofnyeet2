import { bookTour } from '../../src/view/footwork/performance';
import { FOOTWORK_SOUNDS } from '../../src/audio/footwork';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryEvent } from '../../src/sim/types/types';
import { CastView } from '../../src/view/cast';
import { LiveFootwork } from '../../src/view/footwork/live';
import { FOOTWORK_PICTURES } from '../../src/view/footwork/pictures';
import { knockoutStage } from '../interval/knockout';
import type { TestContext } from 'node:test';
import {
  FakePlatform,
  FakeRenderHost,
} from '../../../../packages/testkit/src/index';
import { Litter } from '../../src/view/arena/litter';
import { soundHall } from '../opening/sound-room';
import { theatre } from '../support/theatre';
import { shaderCanvas } from '../support/shader-canvas';

/** Run the real room on a test page with silent audio, observable uploads and a held clock. */
export async function practiceFixture(
  t: TestContext,
  deviceClass: 'mobile' | 'desktop' = 'mobile',
  motion: 'full' | 'reduced' = 'full',
) {
  shaderCanvas(t);
  theatre(t, 768, 768);
  const { audio, context, engine, requests } = await soundHall(t);
  const platform = new FakePlatform({ deviceClass, caps: { motion } });
  const stage = new Litter().view;
  const render = Object.assign(new FakeRenderHost(), {
    stage,
    trackPicture() {},
  });
  const host = { render, platform, audio: engine };
  t.after(() => {
    render.dispose();
    stage.destroy({ children: true });
    platform.dispose();
  });
  return { host, audio, engine, context, requests, render, platform, stage };
}

/** Stage a real command against an attacker whose screen contact can be checked after a turn. */
export async function liveCommand(
  t: TestContext,
  at: { x: number; y: number; h: number } | null,
) {
  const { art, stage } = await knockoutStage(t, false);
  await Promise.all([
    bookTour(),
    ...FOOTWORK_PICTURES.map((path) => art.load(path)),
  ]);
  const { context, audio, frames, engine } = await soundHall(t);
  await audio.load(FOOTWORK_SOUNDS);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  const cast = new CastView(stage.actors, stage.floor, art);
  if (at) cast.where = (uid) => (uid === 42 ? at : null);
  t.after(() => cast.clear());
  stage.frame(0, 0);
  const show = new LiveFootwork(stage, art, audio);
  t.after(() => show.dispose());
  const part = (name: string) => {
    const found = stage.actors.getChildByLabel(name, true);
    if (!found) throw new Error('Missing ' + name);
    return found;
  };
  const step = (tick: number, ...events: FuryEvent[]) => {
    s.step = tick;
    s.time = tick * STEP;
    show.read(cast, s, events);
    show.pose(s, s.time);
  };
  return {
    s,
    stage,
    context,
    part,
    step,
    show,
    art,
    frames,
    engine,
    audio,
    cast,
  };
}

const first = { code: 'LLRR.LLR', side: -1 } as const;
const boot = {
  type: 'special',
  stage: 'fire',
  id: 'orbital',
  footwork: first,
} as const;
const victim = {
  uid: 42,
  x: -200,
  y: 8,
  side: -1,
  kind: 'grunt',
  grade: 'good',
} as const;
const hit = {
  ...victim,
  type: 'hit',
  source: 'special',
  footwork: { ...first, strike: 0, order: 0 },
} as const;
const dead = {
  ...victim,
  type: 'kill',
  cause: 'special',
  actor: 'sheep',
  chain: 1,
  points: 40,
} as const;
const at = { x: -155, y: -56, h: 76 };

/** Events for one boot strike and its victim at the last painted position. */
export const bootContact = { first, boot, hit, dead, at };
