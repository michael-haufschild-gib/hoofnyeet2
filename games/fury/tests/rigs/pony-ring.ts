import type { TestContext } from 'node:test';
import { type FuryAction, furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { stageWave } from '../combat/venue-run';
import { shaderCanvas } from '../support/shader-canvas';

/** A supplied opening or a wave at seed 11, advancing the real input tracks independently of each draw. */
export function ponyRing(t: TestContext, opening?: FuryState) {
  shaderCanvas(t);
  const art = new FuryArt();
  const pony = new PonyView(art);
  const state = opening ?? createFury({ seed: 11 });
  if (!opening) {
    state.phase = 'wave';
    marchingSheep(state, 10, -1);
  }
  let previous = 0;
  const step = (...actions: FuryAction[]) => {
    const events: FuryEvent[] = [];
    furySim.step(state, actions, events);
    for (const ev of events)
      if (ev.type === 'kick' || ev.type === 'super') pony.kick(state, ev);
    return events;
  };
  const draw = () => {
    pony.update(state, state.time, state.time - previous, 1);
    previous = state.time;
  };
  t.after(() => {
    pony.view.destroy({ children: true });
    pony.shadow.destroy({ context: true });
    art.dispose();
  });
  draw();
  return { pony, state, step, draw };
}

/** Level eight leaves the passenger list to the staged kicks on both sides. */
export function wheelRing(t: TestContext) {
  const s = stageWave(8);
  marchingSheep(s, 10, -1);
  return ponyRing(t, s);
}
