import { KNOCKOUT_CUES } from '../../content/finish';
import { ease } from '../../../../../packages/core/src/index';
import { actorDef } from '../../sim/content/roster';
import type { FuryCue } from '../../audio/cues';
import { FarmDeed } from './deed';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { Show } from '../show';
import { regurgitate } from '../openers/reverse/serving';
import { Pedicure } from '../openers/reverse/skate';
import { SecondBite } from '../openers/reverse/fossil';
import { Uppercut } from '../openers/reverse/uppercut';
import type { Headliner } from './headliner';
import { brokenPose, lastBurst } from './finish';
import { COUNTER_FLIGHT } from './counter';

import { PRESS_Y } from './press';
type Knockout = Extract<FuryEvent, { type: 'kill' }>;
const BREAKUP: Partial<Record<Knockout['actor'], FuryCue>> = {
  jaws: 'jaw-pop',
  frostbite: 'ice-pop',
  widow: 'grill-pop',
};

/** Time the shattering sound, deed and camera kick to the first winning blow. */
export function cueRupture(show: Show, ev: Knockout, s: FuryState) {
  const deed = FarmDeed.issue(show.art, show.stage.world, s, ev);
  if (deed) show.banner.deed = show.banner.view.addChildAt(deed, 0);
  const pop = ev.duel || ev.cause === 'super' ? undefined : BREAKUP[ev.actor];
  show.cues.play(ev.actor === 'baler' ? 'unminced' : 'boss-wind');
  show.extras.after(KNOCKOUT_CUES.breakup, () => {
    show.stage.shake(0.73);
    show.cues.play('boss-slam');
    show.cues.play(pop ?? 'boss-pop');
  });
}

function parting(ev: Knockout) {
  return ev.actor === 'turkey' && ev.cause === 'return'
    ? 0.41 - COUNTER_FLIGHT
    : 0.155;
}

function fragmentSide(ev: Knockout, x: number) {
  if (ev.actor === 'baler' || Math.abs(x) <= 30) return ev.side;
  return x < 0 ? -1 : 1;
}

/** Throw the nearest part through the glass unless a returning act needs the middle of the track. */
function breakHeadliner(show: Show, actor: Headliner, ev: Knockout) {
  const { x, y, pivot, scale, rotation } = actor.view;
  const c = Math.cos(rotation);
  const r = Math.sin(rotation);
  const parts = actor.parts();
  const blood = actorDef(ev.actor).blood;
  const nearest = actor.grinder ? -1 : parts.length - 1;
  let index = 0;
  for (const part of parts) {
    if (part.texture === show.stage.scenery.live?.racket?.kept) {
      index++;
      continue;
    }
    const dx = (part.x - pivot.x) * scale.x;
    const dy = (part.y - pivot.y) * scale.y;
    const remains = {
      ...part,
      x: x + dx * c - dy * r,
      y: y + dx * r + dy * c,
      rotation: part.rotation + rotation,
      width: part.width * scale.x,
      height: part.height * scale.y,
      struck: true,
      blood,
    };
    const exit = index === nearest ? 'lens' : 'fling';
    const side = fragmentSide(ev, part.x);
    if (!show.banner?.deed?.carry(remains))
      show.gore.corpse(remains, exit, side, 0.54 + (index % 4) * 0.19);
    index++;
  }
}

// The lip of the bowl rebounds toward centre. The raised claw needs
// room inside the portrait crop for the seal's second bounce.
function displacement(k: number, seated: boolean, ev: Knockout) {
  if (seated) return -38 * ease.outCubic(k * 3);
  return ease.outCubic(k) * (ev.backfire ? 10 : 28);
}

function lastHit(ev: Knockout) {
  if (ev.backfire) return 'backfire';
  return ev.cause === 'return' ? 'return' : 'hoof';
}

/** Keep the actor, including its live recoil track, through the last hit. */
export function curtainCall(
  show: Show,
  ev: Knockout,
  time: number,
  shatter?: (x: number, y: number) => void,
) {
  const span = shatter
    ? Math.max(0.08, KNOCKOUT_CUES.breakup - show.stage.closingAge)
    : 0;
  const actor = show.cast.depart(ev.uid);
  if (!actor) {
    if (shatter) show.extras.after(span, () => shatter(ev.x, -ev.y - 85));
    return;
  }
  const { view } = actor;
  actor.finalHit(time);
  if (shatter) lastBurst(show, view.x, view.y, ev.side);
  actor.hit(time, lastHit(ev));
  const { climate } = actor;
  const works = show.stage.scenery?.live?.works;
  if (climate && works) {
    actor.finish(time);
    return show.extras.play(
      span || KNOCKOUT_CUES.breakup,
      view,
      (k) => climate.reclaim(works, k),
      () => {
        works.erupt(show.arena.flyby);
        shatter?.(view.x, view.y);
      },
    );
  }
  const burst = () => {
    breakHeadliner(show, actor, ev);
    shatter?.(view.x, view.y);
  };
  sendOff(show, actor, ev, time, span, burst);
}

function sendOff(
  show: Show,
  actor: Headliner,
  ev: Knockout,
  time: number,
  span: number,
  burst: () => void,
) {
  if (span && show.stolen?.culprit === ev.uid)
    return show.stolen.launch(show, actor, time, span, ev.side, burst);
  const mill = actor.grinder?.mill;
  if (mill)
    return regurgitate(
      show,
      actor,
      mill,
      ev.side,
      time,
      burst,
      span || undefined,
    );
  playExit(show, actor, ev, time, span, burst);
}

// Keep first casualties within their own side while the other boss is still live.
function reversal(show: Show, actor: Headliner, winning: boolean) {
  const { view } = actor;
  switch (actor.actor) {
    case 'jaws':
      return winning ? new Uppercut(view, show.art) : null;
    case 'frostbite':
      return new Pedicure(view, show.art, winning);
    case 'widow':
      return new SecondBite(view, show.art, winning);
  }
  return null;
}

function playExit(
  show: Show,
  actor: Headliner,
  ev: Knockout,
  time: number,
  span: number,
  burst: () => void,
) {
  const { view } = actor;
  const { x, y, rotation } = view;
  const sx = view.scale.x;
  const sy = view.scale.y;
  const held = show.stage.scenery.live?.finish(
    ev.actor,
    view,
    show.stage.world,
  );
  const closing = held ?? parting(ev);
  const delay = Math.max(closing, span);
  const seated = held !== undefined && ev.actor === 'lobster';
  const recoil = span > 0 && !seated && closing < 0.52;
  // A late first doughnut already owns the mouth through the breakup.
  const trick = closing === parting(ev) ? reversal(show, actor, recoil) : null;
  show.extras.play(
    delay,
    view,
    (k) => {
      view.x = x + ev.side * displacement(k, seated, ev);
      if (recoil) {
        view.scale.set(sx, sy);
        view.rotation = rotation;
        view.y = y;
        brokenPose(actor, time, ev.side, k, show.stage.layout);
      } else {
        view.y = seated ? y : y - k * (72 - k * 43);
        actor.finish(time + k * delay);
      }
      trick?.pose(k, view, ev.side, show.stage.layout.span);
    },
    burst,
  );
}

/** Break both bodies on the shared contact only after the pistons meet. */
export function crushPair(show: Show) {
  const caught = show.press.crush(show);
  if (!caught) return;
  lastBurst(show, 0, PRESS_Y, 1);
  for (const { actor, ev } of caught) {
    if (actor) breakHeadliner(show, actor, ev);
    if (ev.duel?.stage === 'rail') {
      const blood = actorDef(ev.actor).blood;
      show.gore.spray(0, PRESS_Y, blood, 25, ev.side);
      show.gore.giblets(0, PRESS_Y, blood, 5, ev.side);
    }
    actor?.dispose();
  }
}
