import { before, type TestContext } from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import { type FuryAction, furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import type { FuryEvent } from '../../src/sim/types/types';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { PonyView } from '../../src/view/pony-view';
import { marchingSheep } from '../combat/entrants';
import { shaderCanvas } from './shader-canvas';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

/** Issue real combat actions and draw their poses independently at the display cadence. */
export function contactStage(t: TestContext) {
  shaderCanvas(t);
  const art = new FuryArt();
  const pony = new PonyView(art);
  const floor = new Litter().view;
  const actors = new Litter().view;
  actors.sortableChildren = true;
  actors.addChild(pony.view);
  const cast = new CastView(actors, floor, art);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  marchingSheep(s, 10, -1);
  let previous = 0;
  function draw(span = 340) {
    const dt = s.time - previous;
    cast.update(s, s.time, dt, span);
    pony.update(s, s.time, dt, 1);
    previous = s.time;
  }
  function advance(...actions: FuryAction[]) {
    const events: FuryEvent[] = [];
    furySim.step(s, actions, events);
    for (const ev of events) {
      if (ev.type === 'kick') {
        pony.kick(s, ev);
        cast.blows.expect(ev);
      }
      if (ev.type === 'hurt' || ev.type === 'hit' || ev.type === 'bowled')
        cast.contact(pony, s, ev);
      if (ev.type === 'clang' && ev.side)
        cast.contact(pony, s, { ...ev, side: ev.side });
      if (ev.type === 'scatter') cast.scatter(ev, s.time);
      if (ev.type === 'kill') cast.blows.after(ev.uid, () => cast.take(ev.uid));
    }
    return events;
  }
  t.after(() => {
    cast.clear();
    actors.destroy({ children: true });
    floor.destroy({ children: true });
    pony.shadow.destroy({ context: true });
    art.dispose();
  });
  return { s, cast, draw, advance, actors, pony };
}
