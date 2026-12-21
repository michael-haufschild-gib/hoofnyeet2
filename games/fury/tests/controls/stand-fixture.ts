import assert from 'node:assert/strict';
import { random } from '../../../../packages/core/src/index';
import { createFury } from '../../src/sim/sim';
import { SpecialPad } from '../../src/view/controls/special-pad';
import { Pads } from '../../src/view/pads';
import { Hud } from '../../src/view/hud';
import { Gauge } from '../../src/view/controls/gauge';
import { letteringCanvas, posterLines } from '../support/lettering';
import { weaponStage } from '../support/weapon-stage';
import type { TestContext } from 'node:test';
import type { FuryCue } from '../../src/audio/cues';
import type { FuryAction } from '../../src/sim/def';
import { CastView } from '../../src/view/cast';
import { Crowd } from '../../src/view/arena/crowd';
import { Litter } from '../../src/view/arena/litter';
import { FrontRow } from '../../src/view/arena/stands/front-row';
import { BlackBelt } from '../../src/view/specials/black-belt';
import { Rotor } from '../../src/view/specials/rotor';
import { fitLayout } from '../../src/view/stage';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { theatre } from '../support/theatre';
import { SPECIAL_TICKS, specialReach } from '../../src/sim/combat/special';
/** Live bounds including combat pads at this aspect ratio. */
export function standsLayout(width: number, height: number) {
  return fitLayout({
    width,
    height,
    dpr: 2,
    safe: { left: 0, top: 0, right: 0, bottom: 0 },
  });
}

/** Read the visible gauge titles in display order at phone or desktop width. */
export async function scoreboard(t: TestContext, s = chargedWave()) {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  const hud = new Hud(art);
  t.after(() => hud.view.destroy({ children: true }));
  const read = (width = 320, height = 568) => {
    hud.update(s, standsLayout(width, height), 1 / 60);
    return hud.view.children
      .filter((c): c is Gauge => c instanceof Gauge && c.visible)
      .map((c) => c.title.text);
  };
  return { s, read, hud };
}

/** Seat real passengers on both rails by playing the relevant controller tick. */
export async function fenceSeats(t: TestContext, hits: number, uses = 0) {
  const s = chargedWave(uses);
  s.tally.hits = (s.tally.lastSpecial?.atHit ?? 0) + hits;
  const art = theatre(t);
  await art.prepareCommon();
  const back = new Litter().view;
  const fx = new Litter().view;
  const decor = new Litter().view;
  const stage = { back, fx, decor, layout: standsLayout(390, 844) };
  const crowd = new Crowd(art);
  crowd.setRealm('farm');
  back.addChild(crowd.view);
  const heard: FuryCue[] = [];
  const cast = new CastView(fx, decor, art);
  const row = new FrontRow(
    stage,
    art,
    crowd,
    { play: (id) => heard.push(id) },
    cast,
  );
  row.arrive(s);
  const rotor = new Rotor(stage, art);
  const belt = new BlackBelt(stage, art);
  const stand = back.getChildByLabel('front row');
  const flying = fx.getChildByLabel('flying front row');
  if (!stand || !flying) throw new Error('Missing fence');
  const board = () => stand.children.filter((p) => p.visible);
  const out = () => flying.children.filter((p) => p.visible);
  const play = (...input: FuryAction[]) => {
    const events = playButtons(s, ...input);
    row.read(s, events);
    const move = s.meter.special;
    if (move) {
      const age = (s.step - move.startTick) / SPECIAL_TICKS[move.id];
      const reach = specialReach(move.id, age);
      if (move.id === 'copter')
        rotor.pose({ bodyX: 0, bodyY: -75 }, age, reach);
      if (move.id === 'dung') {
        belt.visible = true;
        belt.pose(age, reach, stage.layout.span, 0, 0);
      }
    }
    row.pose(s.time, rotor, belt);
    return events;
  };
  const until = (tick: number) => {
    while (s.step < tick) play();
  };
  t.after(() => {
    row.clear();
    cast.clear();
    back.destroy({ children: true });
    fx.destroy({ children: true });
    decor.destroy({ children: true });
  });
  marchingSheep(s, 10, -1);
  return { row, s, play, board, out, until, stage, art, heard, cast, crowd };
}

/** A real pair of pads, the hidden floor marks and their live arena draw. */
export async function kickFloor(t: TestContext) {
  const { actors, art, cast, layout } = await weaponStage(t);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  const pads = new Pads(art, random(11));
  const { marks } = pads;
  t.after(() => {
    pads.view.destroy({ children: true, context: true });
    if (!marks.destroyed) marks.destroy({ children: true, context: true });
  });
  const draw = (fit = layout) => {
    cast.update(s, s.time, 0, fit.span);
    pads.update(s, fit, cast, 0);
  };
  draw();
  const [left, cue, right, far] = marks.children;
  if (!left || !cue || !right || !far) throw new Error('Missing floor marks');
  if (
    !(
      'context' in left &&
      'context' in right &&
      'geometry' in cue &&
      'geometry' in far
    )
  )
    throw new Error(
      'Expected each painted plate immediately below its closing ring',
    );
  return { actors, cast, s, pads, marks, left, cue, right, far, layout, draw };
}

/** Matching tin stacks, their live labels and contact poses through rotation. */
export async function pairedStacks(t: TestContext, level = 31, riders = 4) {
  const { actors, cast, s, pads, draw: paint } = await kickFloor(t);
  s.stop = level - 1;
  const a = marchingSheep(s, 0.42, -1);
  const b = marchingSheep(s, 0.42, 1);
  for (const e of [a, b]) {
    e.hard = true;
    e.riders = riders;
  }
  function draw(w = 320, h = 568) {
    const fit = standsLayout(w, h);
    paint(fit);
    return pads.view.children.slice(0, 2).map((pad, i) => {
      const lines = posterLines(pad.children.at(-1)?.children ?? []);
      const first = lines[0];
      const name = lines[1];
      if (first && name) {
        const box = i === 0 ? fit.pads.L : fit.pads.R;
        const bounds = first.getBounds();
        const verb = name.getBounds();
        assert.ok(bounds.height >= 10);
        assert.ok(bounds.minX >= box.x && bounds.maxX <= box.x + box.w);
        assert.ok(i ? bounds.minX > verb.maxX : bounds.maxX < verb.minX);
      }
      return lines.map((line) => line.text);
    });
  }
  function to(tick: number) {
    while (s.step < tick) playButtons(s);
  }
  function stamps(name: string) {
    return actors.getChildrenByLabel(name).filter((item) => item.visible);
  }
  return { a, b, draw, to, s, cast, stamps };
}

/** A live SPECIAL key with the same textured teeth and captions as the arena. */
export async function loadedSpecialPad(
  t: TestContext,
  width: number,
  height: number,
) {
  const art = theatre(t, width, height);
  await art.prepareCommon();
  const pad = new SpecialPad(art);
  t.after(() => pad.view.destroy({ children: true }));
  const top = pad.view.children.at(-1);
  if (!top) throw new Error('Missing gold key');
  return { pad, top };
}
