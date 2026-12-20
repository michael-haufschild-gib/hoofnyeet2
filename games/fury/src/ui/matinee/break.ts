import {
  attachAt,
  holdPose,
  poseProgress,
  tossCel,
  type CelJoint,
} from './pose';
import { blink, REEL, titleTake } from './take';

const CAST = titleTake(0);
const PLACE = { x: 83, y: 224, angle: 0 };
const KICK = 6;
const NEXT = 6.625;

/** Duration of the single shot above the level 39 prizes. */
export const COFFEE_SECONDS = 5;
function exchange(t: number) {
  if (t < 1.875) return 'NIETZSCHE AGAIN?';
  if (t < 4.125) return 'ETERNAL RECURRENCE.';
  if (t < KICK) return 'WE JUST DID THIS.';
  if (t >= 7.25) return 'FUCK. HE WAS RIGHT.';
  return null;
}

// A held grip follows the mouth exactly, even while the actor gestures.
function deliver(tray: CelJoint, lip: CelJoint, u: number, arc: number) {
  return u === 1 ? lip : tossCel(tray, lip, u, arc);
}

function speech(t: number, start: number, end: number) {
  return (
    holdPose(t, start, start + 0.08, end - 0.12, end) *
    Math.abs(Math.sin(13 * (t - start)))
  );
}

function thief(t: number) {
  const sip = holdPose(t, 0.625, 1, 1.375, 1.75);
  const gulp = holdPose(t, 1, 1.21, 1.3, 1.56);
  const lean = holdPose(t, 1.92, 2.5, 2.66, 3.23);
  const chew =
    holdPose(t, 3.02, 3.1, 3.91, 4.08) *
    (0.5 + 0.5 * Math.cos((t - 3.125) * Math.PI * 6));
  const jaw =
    0.64 * chew +
    0.34 *
      (speech(t, 0.04, 0.66) + speech(t, 4.23, 5.39) + speech(t, 7.18, 7.5));
  const deadpan = holdPose(t, 4.1, 4.44, 5.52, 5.78);
  const kick = holdPose(t, 5.74, KICK, 6.08, 6.49);
  const shock = poseProgress(t, 7, 7.28);
  const head = {
    x: 125 + 38 * lean - 14 * kick - 12 * shock,
    y:
      158 +
      8 * lean -
      11 * gulp -
      5 * shock +
      5 * jaw +
      4 * Math.sin((t * Math.PI * 4) / REEL),
    angle:
      0.04 +
      0.13 * lean -
      0.13 * gulp -
      0.1 * chew -
      0.12 * deadpan +
      0.12 * kick -
      0.16 * shock,
  };
  const pony = {
    ...CAST.pony,
    head,
    t,
    jaw: jaw + 0.19 * shock,
    itch: 0.91 * shock,
    sniff: 0.36 + 0.31 * lean + 0.38 * shock,
    smug: 0.55 * chew,
    buck: kick,
    lid: Math.max(gulp, blink(t, 0.52, 2.68, 3.3, 5.86, 6.98), 0.29 * deadpan),
  };
  const lip = attachAt(head, 44, 57 + 10 * pony.jaw, -0.42 * gulp);
  const cup = deliver(PLACE, lip, sip, 12);
  return { pony, lip, cup, kick };
}

function philosopher(t: number) {
  const startled = holdPose(t, 2.52, 2.83, 3.18, 3.54);
  const mad = holdPose(t, 3.2, 3.83, 5.61, 5.89);
  const hit = holdPose(t, 5.94, KICK, 6.08, 6.36);
  const talk = speech(t, 1.97, 3.24);
  const roll = t >= NEXT ? 0 : Math.max(0, (t - KICK) * 2);
  const slide = t >= NEXT ? 1 - poseProgress(t, NEXT, 7.28) : 0;
  const head = {
    x: 595 + 18 * startled - 17 * mad + 430 * roll + 315 * slide,
    y:
      163 -
      14 * startled +
      5 * talk -
      170 * roll * (1 - 0.85 * roll) +
      3 * Math.sin((t * Math.PI * 8) / REEL),
    angle: -0.05 - 0.14 * mad + 0.22 * startled + roll * 4.5 - 0.14 * slide,
  };
  const lamb = {
    ...CAST.lamb,
    head,
    t: 0.9 + 0.32 * Math.sin((t * Math.PI * 8) / REEL),
    mad,
    hit,
    loft: 0.76 * talk + startled,
    riding: holdPose(t, 2.56, 2.78, 3.77, 4.25),
    lid: Math.max(blink(t, 0.82, 1.68, 4.85, 7.17), 0.24 * mad, hit),
  };
  const holder = attachAt(head, -35, 41, 0.07 + 0.15 * lamb.loft + 0.09 * mad);
  const ember = attachAt(holder, -70, 0);
  return { lamb, ember, slide: Math.min(1, roll) + slide };
}

// Mount the right rim on a gold tooth. Tip the cup, not the rest of the booth.
function fatherFloss(t: number) {
  const recoil = holdPose(t, 6.07, 6.25, 6.48, 6.84);
  const sip = holdPose(t, 1.95, 2.37, 2.8, 3.18);
  const nod = Math.sin((t * Math.PI * 8) / REEL);
  const head = {
    x: 404 + 14 * recoil,
    y: 153 + 3 * nod - 8 * recoil,
    angle: 0.07 * nod + 0.33 * recoil - 0.23 * sip,
  };
  const rim = attachAt(head, -19, 21, 0.71);
  const cup = deliver(
    { x: head.x - 32, y: head.y + 48, angle: -0.38 * recoil },
    attachAt(rim, -39, 0),
    sip,
    7,
  );
  return { head, recoil, cup };
}

const TARGET = attachAt(philosopher(KICK).lamb.head, -60, 16);

function stolen(t: number, lip: CelJoint, slide: number) {
  const bites = t >= NEXT || t < 3.24 ? 0 : t < 3.58 ? 1 : 2;
  const plate = { x: 407 + 420 * slide, y: 243, angle: 0 };
  const dish = deliver(plate, lip, holdPose(t, 2.55, 3.09, 3.63, 4.02), 36);
  const grab = deliver(
    { x: 182, y: 339, angle: 0 },
    dish,
    holdPose(t, 2.1, 2.48, 3.61, 3.94),
    30,
  );
  return { plate, dish, grab, bites };
}

/** Contact poses use the same time base as the opening reel. Hold on the returning sheep. */
export function buffetTake(seconds: number) {
  const t = Math.min(seconds / COFFEE_SECONDS, 1) * REEL;
  const horse = thief(t);
  const { lamb, ember, slide } = philosopher(t);

  const lift = holdPose(t, 5.28, 5.75, 6.22, 6.72);
  const boot = deliver(
    { x: 308 + 22 * lift, y: 592 - 166 * lift, angle: 0 },
    TARGET,
    horse.kick,
    17,
  );
  return {
    t,
    line: exchange(t),
    ...horse,
    lamb,
    boot,
    ember,
    floss: fatherFloss(t),
    ...stolen(t, horse.lip, slide),
  };
}

/** An exposure with the actors and their props already registered. */
export type BuffetCel = ReturnType<typeof buffetTake>;
