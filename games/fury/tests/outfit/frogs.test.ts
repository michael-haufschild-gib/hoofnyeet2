import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { DROP_TIME } from '../../src/sim/gear/gadgets';
import { createFury } from '../../src/sim/sim';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { Gizmos } from '../../src/view/gear/gizmos';
import type { Theatre } from '../../src/view/supers/weapon';
import { ponyRing } from '../rigs/pony-ring';
import { theatre } from '../support/theatre';

async function delivery(t: TestContext) {
  const state = createFury({ seed: 11, perks: ['frog'] });
  state.phase = 'wave';
  const art = theatre(t);
  await art.prepareCommon();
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
  return { state, effects, sparks, sounds, at };
}

void test('a frog that never landed before death is silent on the frozen frame and can rain again on the retry', async (t) => {
  const { state, effects, sounds, sparks, at } = await delivery(t);
  const ev = {
    type: 'gadget',
    id: 'frog',
    x: 320,
    side: 1,
    delay: DROP_TIME,
  } as const;
  effects.fire(ev, 0);
  at(0.25);
  const frog = effects.view.children.at(-1);
  state.phase = 'dead';
  effects.update(state, 0.15);
  effects.update(state, 0.15);
  assert.deepEqual(sounds, []);
  assert.equal(frog?.visible, false);
  effects.clear();
  state.phase = 'wave';
  state.time = 0;
  effects.fire(ev, 0);
  at(0.44);
  assert.equal(frog?.visible, true);
  state.time = DROP_TIME;
  effects.update(state, 0.01);
  assert.equal(frog?.visible, false);
  assert.equal(sparks.length, 1);
});

void test('a capped display frame still lands a rain of three frogs on their recorded strike times and only once', async (t) => {
  const { state, effects, sounds, sparks } = await delivery(t);
  for (let i = 0; i < 3; i++) {
    effects.fire(
      {
        type: 'gadget',
        id: 'frog',
        x: -280 - i * 10,
        side: -1,
        delay: DROP_TIME + i * 0.08,
      },
      0,
    );
  }
  state.time = 0.59;
  effects.update(state, 0.03);
  effects.update(state, 0);
  assert.deepEqual(sounds, ['frog', 'frog']);
  state.time = 0.67;
  effects.update(state, 0.03);
  assert.equal(sparks.length, 3);
  state.time = 0.98;
  effects.update(state, 0.24);
  assert.deepEqual(sounds, ['frog', 'frog', 'frog']);
});
