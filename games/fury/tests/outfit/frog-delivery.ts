import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import { DROP_TIME } from '../../src/sim/gear/gadgets';
import { createFury } from '../../src/sim/sim';
import type { Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { Gizmos } from '../../src/view/gear/gizmos';
import type { Theatre } from '../../src/view/supers/weapon';
import { ponyRing } from '../rigs/pony-ring';
import { theatre } from '../support/theatre';

/** A single airborne passenger, timed off the real order. */
export function rainOrder(x: number, delay = DROP_TIME) {
  const side: Side = x < 0 ? -1 : 1;
  return { type: 'gadget', id: 'frog', x, side, delay } as const;
}

/** Load actual fridge, hinged hatch and riders on a bent track for a clocked delivery. */
export async function frogDelivery(t: TestContext) {
  const state = createFury({ seed: 11, perks: ['fridge', 'frog'] });
  state.phase = 'wave';
  const art = theatre(t);
  await art.prepareCommon();
  await art.prepareOutfit(['fridge', 'frog']);
  const sparks: number[][] = [];
  const sounds: string[] = [];
  const litter = new Litter();
  const actors = new Litter().view;
  const fx = new Litter().view;
  const layout = { span: 290 };
  const on = {
    art,
    roll: () => 0.5,
    stage: { layout, actors, fx },
    cues: { play: (cue: string) => sounds.push(cue) },
    gore: { spray: (x: number, y: number) => sparks.push([x, y]) },
    arena: { leave: litter.drop.bind(litter) },
  } as unknown as Theatre;
  const cast = new CastView(actors, actors, art);
  const effects = new Gizmos(on, ponyRing(t).pony.outfit, cast);
  fx.addChild(actors, effects.view);
  t.after(() => {
    effects.clear();
    litter.clear();
    cast.clear();
    fx.destroy({ children: true, context: true });
  });
  function at(time: number) {
    const dt = time - state.time;
    state.time = time;
    effects.update(state, dt);
    litter.update(0, 0);
  }
  function drop(side: Side, frogs?: number[]) {
    const x = 360 * side;
    state.freezer = {
      d: 360,
      land: DROP_TIME,
      side,
      ammo: 1,
      next: 1,
      until: 2.5,
    };
    effects.fire(
      {
        type: 'gadget',
        id: 'fridge',
        x,
        delay: DROP_TIME,
        side,
        ...(frogs ? { frogs } : {}),
      },
      0,
    );
    at(0);
  }
  function part(name: string) {
    const child = fx.getChildByLabel(name, true);
    if (!child) assert.fail('Missing ' + name);
    return child;
  }
  return { state, at, drop, part, sparks, sounds, litter, effects, layout };
}
