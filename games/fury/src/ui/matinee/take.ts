import { ease } from '../../../../../packages/core/src/index';

/** Seconds from the first nudge to the next. */
export const REEL = 22;

/** A joint in the cartoon's drawing plane. */
interface Joint {
  x: number;
  y: number;
  angle: number;
}

/** Follow an attachment, including the parent's turn. */
export function attachAt(
  { x, y, angle }: Joint,
  dx: number,
  dy: number,
  turn = 0,
): Joint {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: x + dx * c - dy * s,
    y: y + dx * s + dy * c,
    angle: angle + turn,
  };
}

/** The left-facing pony is drawn in the reflected half of the stage. */
function reflectAt({ x, y, angle }: Joint): Joint {
  return { x: 960 - x, y, angle: -angle };
}

/** SVG alone needs degrees. */
export function placeCel({ x, y, angle }: Joint) {
  return `translate(${x} ${y}) rotate(${(angle * 180) / Math.PI})`;
}

function span(t: number, from: number, to: number) {
  return ease.smoothstep((t - from) / (to - from));
}

/** Anticipate, hold, release. Times are absolute so a dropped frame never changes a landing. */
export function holdPose(
  t: number,
  start: number,
  inAt: number,
  outAt: number,
  end: number,
) {
  return span(t, start, inAt) - span(t, outAt, end);
}

function blink(t: number, ...times: number[]) {
  return times.reduce(
    (lid, at) => Math.max(lid, span(Math.abs(t - at), 0.13, 0.02)),
    0,
  );
}

function ponyTake(t: number, tug: number, snap: number) {
  const breath = Math.sin((t * Math.PI * 8) / REEL);
  const flutter = holdPose(t, 2, 2.6, 4.32, 4.73);
  const itch = flutter * (0.6 + 0.4 * Math.sin(t * 22));
  const crouch = holdPose(t, 4.15, 4.99, 5.16, 5.35);
  const buck = holdPose(t, 5.13, 5.39, 5.64, 6.26);
  const land = holdPose(t, 6.11, 6.3, 6.35, 6.72);
  const shock = holdPose(t, 6.4, 6.57, 6.6, 6.94);
  const strut = holdPose(t, 7.62, 8.44, 11.72, 12.36);
  const eye = holdPose(t, 12.11, 12.39, 13.15, 13.54);
  const stretch = holdPose(t, 13.45, 14.3, 15.53, 15.86);
  const chest = {
    x: 589 + 11 * crouch - 9 * buck - 22 * tug + 35 * stretch + 18 * snap,
    y:
      353 +
      3 * breath +
      39 * crouch -
      56 * buck +
      22 * land -
      12 * itch +
      15 * tug,
    angle: -0.06 - 0.04 * crouch + 0.39 * buck - 0.1 * strut + 0.09 * snap,
  };
  const peek =
    holdPose(t, 1.67, 2.25, 4.88, 5.27) +
    holdPose(t, 16.6, 17.22, 20.54, 21.53);
  const head = attachAt(
    chest,
    139 + 8 * strut - 21 * peek - 21 * tug,
    -127 -
      4 * breath -
      15 * strut -
      19 * itch +
      25 * shock +
      18 * eye +
      12 * tug,
    0.02 +
      0.04 * breath -
      0.27 * peek +
      0.28 * buck -
      0.17 * itch -
      0.27 * strut -
      0.16 * tug +
      0.18 * snap,
  );
  const jaw =
    0.76 +
    0.07 * breath -
    0.68 * peek +
    0.69 * itch -
    0.73 * crouch +
    0.23 * buck -
    0.58 * holdPose(t, 6.33, 6.5, 7.69, 8.25) -
    0.4 * strut +
    0.19 * eye -
    0.7 * stretch;
  return {
    t,
    chest,
    head,
    buck,
    crouch,
    itch,
    tug,
    jaw: ease.linear(jaw),
    lid: Math.max(
      blink(t, 1.41, 3.18, 6.6, 7.35, 12.26, 17.4, 19.94),
      crouch,
      stretch,
      snap,
    ),
    glance: peek + eye + holdPose(t, 0, 0.43, 0.85, 1.32),
    smug: strut + holdPose(t, 18.2, 19.4, 20.42, 21.39),
    lift:
      1 -
      holdPose(t, 2.04, 2.36, 7.8, 8.3) -
      holdPose(t, 12.35, 12.6, 19.74, 20.34),
  };
}

function lambTake(t: number, tug: number, snap: number) {
  const trot = holdPose(t, 0.5, 1, 2.2, 2.39);
  const sniff = holdPose(t, 2.18, 2.6, 4.4, 4.79);
  const brace = holdPose(t, 4.65, 4.99, 5.23, 5.36);
  const fly = ease.linear((t - KICK) / 1.03);
  const smash = holdPose(t, 5.3, 5.43, 5.49, 5.81);
  const land = holdPose(t, 6.24, 6.41, 6.45, 6.77);
  const mad = holdPose(t, 8.96, 10.18, 15.6, 15.98);
  const anger = mad * (0.4 + 0.6 * Math.sin(27 * t));
  const spit = holdPose(t, 11.26, 11.49, 11.62, 12.13);
  const hit = holdPose(t, 16.18, 16.33, 16.41, 16.97);
  const pick = holdPose(t, 17.66, 18.74, 19.2, 20.11);
  const chest = {
    x:
      819 -
      83 * span(t, 0.51, 2.38) +
      99 * ease.outQuad(fly) -
      16 * span(t, 17.43, 19.75) +
      15 * tug -
      30 * snap +
      6 * anger -
      12 * pick,
    y:
      448 -
      14 * Math.abs(Math.sin(t * 6)) * trot -
      18 * sniff +
      19 * brace -
      460 * fly * (1 - fly) +
      41 * (land + hit) +
      17 * pick +
      12 * tug,
    angle:
      0.07 * sniff +
      0.26 * smash +
      2 * Math.PI * span(t, 5.44, 6.32) +
      0.13 * tug -
      0.14 * snap -
      0.27 * pick,
  };
  const bob = Math.sin((t * Math.PI * 16) / REEL);
  const head = attachAt(
    chest,
    -51 - 11 * sniff + 19 * smash + 7 * spit - 8 * pick,
    -62 + 4 * bob + 18 * brace + 28 * hit + 7 * anger + 55 * pick - 14 * spit,
    0.08 +
      0.06 * bob +
      0.09 * sniff +
      0.95 * smash -
      0.15 * mad +
      0.39 * spit -
      0.73 * pick,
  );
  return {
    t,
    chest,
    head,
    trot,
    fly,
    brace,
    smash,
    mad,
    spit,
    hit,
    pick,
    tug,
    sniff,
    land,
    lid: Math.max(
      blink(t, 0.67, 2.36, 4.96, 6.4, 8.9, 9.17, 17.04, 19.2),
      smash,
      hit,
    ),
    naked: holdPose(t, 5.34, 5.46, 16.25, 16.32),
    eye: attachAt(head, -6, -5),
    mouth: attachAt(head, -32, 30),
  };
}

function toss(from: Joint, to: Joint, u: number, height: number) {
  return {
    x: from.x + (to.x - from.x) * u,
    y: from.y + (to.y - from.y) * u - 4 * height * u * (1 - u),
    angle: from.angle + (to.angle - from.angle) * u,
  };
}

const KICK = 5.36;
const COLLISION = lambTake(KICK, 0, 0);

function loosenDaisy(t: number, lamb: ReturnType<typeof lambTake>) {
  const drop = ease.linear((t - KICK) / 1.26);
  const rest = drop - span(t, 18.61, 18.9);
  const bounce = holdPose(t, 6.62, 6.79, 6.81, 7.02);
  const stem = { x: 758, y: 525 - 21 * bounce, angle: -0.27 + bounce * 0.19 };
  const grab = drop > 0 && drop < 1 ? COLLISION.mouth : lamb.mouth;
  const mouth = {
    ...grab,
    angle: Math.atan2(Math.sin(grab.angle), Math.cos(grab.angle)),
  };
  const flower = toss(mouth, stem, rest, drop < 1 ? 242 : 0);
  flower.angle += drop * Math.PI * 2;
  return { flower, rest };
}

function followWool(
  t: number,
  pony: ReturnType<typeof ponyTake>,
  lamb: ReturnType<typeof lambTake>,
) {
  const launch = ease.linear((t - KICK) / 1.19);
  const yank = ease.linear((t - 15.52) / 0.79);
  const wig = reflectAt(attachAt(pony.head, -19, -109, -0.17));
  const there = t < 15.52;
  const worn = launch - yank;
  // The lamb somersaults underneath. Release the wool from its launch pose.
  const bare = there && launch > 0 ? COLLISION.chest : lamb.chest;
  const wool = toss(bare, wig, worn, there ? 181 : 89);
  wool.angle =
    (((bare.angle + Math.PI) % (Math.PI * 2)) - Math.PI) * (1 - worn) +
    wig.angle * worn -
    2 * Math.PI * worn;
  const size = 1 + 0.43 * worn;
  const hook = attachAt(wool, 53 * size, 9 * size);
  const shot = ease.linear((t - 11.45) / 0.93);
  const snag = shot - span(t, 15.97, 16.28);
  const eye = toss(lamb.eye, hook, snag, 182 * (1 - span(t, 12.5, 13)));
  eye.angle =
    lamb.eye.angle + snag * (hook.angle + 4 * Math.PI - lamb.eye.angle);
  return { wool, size, eye, worn };
}

/** A two-shot, the tickle insert, the reveal, a close-up on the offended party and the final tug. */
function cameraTake(t: number) {
  const nudge = holdPose(t, 0.2, 4.73, 4.92, 5.26);
  const wig = holdPose(t, 6.58, 7.85, 8.99, 9.28);
  const mad = holdPose(t, 9, 9.34, 11.18, 11.58);
  const pluck = holdPose(t, 17.06, 18.67, 19.19, 21.64);
  const z = 1 + 0.13 * nudge + 0.43 * wig + 0.92 * mad + 0.25 * pluck;
  const x = 480 - 4 * nudge - 134 * wig + 218 * mad + 29 * pluck;
  const y = 320 + 4 * nudge - 104 * wig + 58 * mad + 52 * pluck;
  return { x, y, z };
}

/** Sample one looping cartoon cel in seconds. */
export function titleTake(time: number) {
  const t = time % REEL;
  const tug =
    holdPose(t, 12.78, 15.29, 15.48, 15.73) * (0.86 + 0.14 * Math.cos(t * 18));
  const snap = holdPose(t, 15.51, 15.86, 15.94, 16.33);
  const pony = ponyTake(t, tug, snap);
  const lamb = lambTake(t, tug, snap);
  return {
    t,
    pony,
    lamb,
    camera: cameraTake(t),
    ...followWool(t, pony, lamb),
    ...loosenDaisy(t, lamb),
  };
}

/** Mutually attached stage pieces sampled at one exposure. */
export type CartoonCel = ReturnType<typeof titleTake>;
