import type { TestContext } from 'node:test';
import type { FuryCue } from '../../src/audio/cues';
import { SPECIAL_COST } from '../../src/sim/types/special';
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

/** Seat real passengers on both rails by playing the relevant controller tick. */
export async function fenceSeats(t: TestContext, hits: number, uses = 0) {
  const s = chargedWave(uses);
  s.tally.hits = uses * SPECIAL_COST + hits;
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
