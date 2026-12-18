import { ease } from '../../../../../packages/core/src/index';
import { actorDef } from '../../sim/content/roster';
import type { FuryEvent } from '../../sim/types/types';
import type { Show } from '../show';
import type { Headliner } from './headliner';

type Knockout = Extract<FuryEvent, { type: 'kill' }>;
const PARTING = 0.155;

/** Send the nearest part through the glass. The others keep the angle at which the joint gave way. */
function breakUp(show: Show, actor: Headliner, ev: Knockout) {
  const { x, y, pivot, scale } = actor.view;
  const parts = actor.parts();
  const blood = actorDef(ev.actor).blood;
  let index = 0;
  for (const part of parts) {
    const remains = {
      ...part,
      x: x + part.x * scale.x,
      y: y + (part.y - pivot.y) * scale.y,
      width: part.width * scale.x,
      height: part.height * scale.y,
      struck: true,
      blood,
    };
    const exit = index === parts.length - 1 ? 'lens' : 'fling';
    const side = part.x < -30 ? -1 : part.x > 30 ? 1 : ev.side;
    show.gore.corpse(remains, exit, side, 0.54 + (index % 4) * 0.19);
    index++;
  }
}

/** Keep the actor, including its live recoil track, through the last hit. */
export function curtainCall(show: Show, ev: Knockout, time: number) {
  const actor = show.cast.depart(ev.uid);
  if (!actor) return;
  const { view } = actor;
  const { x, y } = view;
  const returned = ev.cause === 'return';
  const hit = ev.backfire ? 'backfire' : returned ? 'return' : 'hoof';
  actor.hit(time, hit);
  show.extras.play(
    PARTING,
    view,
    (k) => {
      view.x = x + ev.side * ease.outCubic(k) * (ev.backfire ? 10 : 28);
      view.y = y - k * (72 - k * 43);
      actor.finish(time + k * PARTING);
    },
    () => breakUp(show, actor, ev),
  );
}
