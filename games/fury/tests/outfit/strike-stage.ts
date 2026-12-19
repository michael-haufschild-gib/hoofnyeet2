import type { TestContext } from 'node:test';
import type { Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { FuryArt } from '../../src/view/art';
import { Gizmos } from '../../src/view/gear/gizmos';
import type { Theatre } from '../../src/view/supers/weapon';
import { ponyRing } from '../rigs/pony-ring';

/** Stage a real discharge on gimballed layers so misplaced joints show through turns. */
export function strikeStage(t: TestContext) {
  const actors = new Litter().view;
  const world = new Litter().view;
  const { pony, state, draw, step } = ponyRing(t);
  const sparks: number[][] = [];
  const art = new FuryArt();
  const sounds: string[] = [];
  const on = {
    art,
    cues: {
      play(id: string) {
        sounds.push(id);
      },
    },
    roll: () => 0.5,
    gore: { spray: (x: number, y: number) => sparks.push([x, y]) },
    stage: { layout: { span: 290 }, actors, fx: world },
  } as unknown as Theatre;
  const cast = new CastView(actors, actors, art);
  const effects = new Gizmos(on, pony.outfit, cast);
  world.addChild(actors, effects.view);
  actors.addChild(pony.view);
  world.scale.set(0.83);
  world.rotation = 0.04;
  world.position.set(163, 298);
  actors.position.set(8, -10);
  actors.rotation = -0.03;
  t.after(() => {
    effects.clear();
    cast.clear();
    art.dispose();
    pony.view.removeFromParent();
    world.destroy({ children: true });
  });
  function zap(side: Side, x: number, target = 0) {
    const event = {
      type: 'gadget',
      id: 'coil',
      side,
      x,
      delay: 0,
      target,
    } as const;
    pony.outfit.cue(state, event);
    return effects.fire(event, state.time);
  }
  function render(dt: number) {
    draw();
    effects.update(state, dt);
    return effects.view.children.filter(
      (c) => c.label === 'plasma' && c.visible,
    );
  }
  return {
    render,
    zap,
    effects,
    sparks,
    sounds,
    state,
    step,
    pony,
    world,
    cast,
    actors,
  };
}
