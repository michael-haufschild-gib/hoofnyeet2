import { bookCompany } from '../../src/view/openers/booking';
import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import type { Side } from '../../src/sim/types/types';
import { Evidence } from '../../src/view/arena/evidence';
import { Flyby } from '../../src/view/arena/flyby';
import { BANNER_PILOT } from '../../src/view/players/program';
import { Litter } from '../../src/view/arena/litter';
import { flingBit } from '../../src/view/players/fall';
import { CastView, TIN_HAT } from '../../src/view/cast';
import { fitLayout } from '../../src/view/stage';
import { SuperShow } from '../../src/view/supers/super-show';
import type { Theatre } from '../../src/view/supers/weapon';
import { marchingSheep } from '../combat/entrants';
import { letteringCanvas } from './lettering';
import { theatre } from './theatre';

/** March a real attacker into a weapon, then follow its joints through the handoff. */
export async function weaponStage(t: TestContext, width = 390, height = 844) {
  letteringCanvas(t);
  const art = theatre(t);
  await Promise.all([
    bookCompany(),
    art.prepareCommon(),
    art.prepareStop(standardRoute(), 0),
    art.load(BANNER_PILOT),
    art.load(TIN_HAT),
  ]);
  const actors = new Litter().view;
  const litter = new Litter();
  const floor = new Litter().view;
  const decor = new Litter().view;
  const cast = new CastView(actors, floor, art);
  const cues: string[] = [];
  const splash: number[] = [];
  const quiet = () => {};
  const layout = fitLayout({
    width,
    height,
    safe: { top: 0, bottom: 0, left: 0, right: 0 },
    dpr: 2,
  });
  const flyby = new Flyby(art, () => 0.4);
  const evidence = new Evidence();
  const loose: ReturnType<typeof flingBit>[] = [];
  const tooth = () => {
    const part = flingBit(
      decor,
      art.common('carnage/tooth'),
      112,
      -34,
      0xfff,
      17,
    );
    loose.push(part);
    return part.sprite;
  };
  const show = new SuperShow({
    art,
    cast,
    stage: { floor, decor, actors, layout, shake: quiet, zoomPunch: quiet },
    ink: {
      shock: quiet,
      impact: quiet,
      heat: quiet,
      flash: quiet,
      lunge: quiet,
    },
    rupture: { fire: quiet },
    cues: { play: (sound: string) => cues.push(sound) },
    roll: () => 0.23,
    gore: {
      liftTeeth: () => loose.splice(0).map((bit) => bit.sprite),
      spray: quiet,
      giblets: quiet,
      onSmack: quiet,
      stain: quiet,
    },
    arena: {
      evidence,
      scroll: 0,
      flyby,
      leave: litter.drop.bind(litter),
      props: { smash: () => [] },
      crowd: {
        flatten: quiet,
        splash: (_x: number, blood: number) => splash.push(blood),
      },
    },
  } as unknown as Theatre);
  const s = createFury({ seed: 11 });
  function feed(at = 0.74, side: Side = 1) {
    const e = marchingSheep(s, at, side);
    cast.update(s, s.time, 0, layout.span);
    const remains = cast.take(e.uid, true);
    s.enemies.length = 0;
    if (!remains?.player) throw new Error('Lost the sheep on handoff');
    assert.equal(show.feed(remains, s, e.uid, e.x), true);
    return remains.player;
  }
  t.after(() => {
    show.clear();
    litter.clear();
    litter.view.destroy();
    cast.clear();
    evidence.clear();
    evidence.view.destroy();
    flyby.view.destroy({ children: true, context: true });
    actors.destroy({ children: true });
    floor.destroy({ children: true });
    decor.destroy({ children: true });
  });
  return {
    show,
    feed,
    actors,
    cues,
    splash,
    tooth,
    tins: cast.tins,
    evidence,
    cast,
    art,
    layout,
  };
}
