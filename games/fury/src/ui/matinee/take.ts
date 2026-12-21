import {
  type CelJoint,
  attachAt,
  holdPose,
  poseProgress,
  reflectCel,
  tossCel,
} from './pose';
import { ease } from '../../../../../packages/core/src/index';

/** Seconds between contestants. */
export const REEL = 7.5;

/** Eyelids close and reopen around each given time, in seconds. */
export function blink(t: number, ...times: number[]) {
  return times.reduce(
    (lid, at) => Math.max(lid, poseProgress(Math.abs(t - at), 0.13, 0.02)),
    0,
  );
}

/** Contact times shared by the actors and the effects. */
export const KICK = 1;
/** The instant the incisors give way. */
export const RIP = 4.375;
/** The second kick sends this contestant out of the ring. */
export const BOOT = 5.875;
const CHANGE = 6.55;

type Contestant = 'hungry' | 'barber' | 'king';

function ponyTake(t: number, tug: number, sniff = 0) {
  const breath = Math.sin((t * Math.PI * 6) / REEL);
  const itch = holdPose(t, 0.3, 0.41, 0.62, 0.75);
  const crouch =
    holdPose(t, 0.61, 0.8, 0.85, 1) + holdPose(t, 5.45, 5.7, 5.75, BOOT);
  const buck =
    holdPose(t, 0.85, KICK, 1.21, 1.48) + holdPose(t, 5.74, BOOT, 6.13, 6.42);
  const land =
    holdPose(t, 1.41, 1.49, 1.55, 1.69) + holdPose(t, 6.35, 6.44, 6.51, 6.66);
  const shock =
    holdPose(t, 1.58, 1.7, 1.76, 1.94) + holdPose(t, 3.06, 3.2, 3.24, 3.42);
  const strut =
    holdPose(t, 1.76, 2.02, 2.59, 2.94) + holdPose(t, 6.48, 6.76, 7.03, 7.39);
  const snap = holdPose(t, 4.04, RIP, 4.46, 4.69);
  const peek =
    holdPose(t, 0.04, 0.3, 0.86, 1.05) +
    holdPose(t, 3, 3.2, 3.87, 4.38) +
    holdPose(t, 4.59, 4.89, 5.71, 5.88);
  const chest = {
    x: 589 + 11 * crouch - 9 * buck - 17 * tug + 14 * snap,
    y:
      353 +
      3 * breath +
      39 * crouch -
      56 * buck +
      22 * land -
      17 * itch +
      12 * tug,
    angle: -0.06 - 0.04 * crouch + 0.39 * buck - 0.08 * strut + 0.08 * snap,
  };
  const head = attachAt(
    chest,
    139 + 8 * strut - 16 * peek - 18 * tug + 8 * snap,
    -127 -
      4 * breath -
      11 * strut -
      19 * itch +
      24 * shock +
      8 * tug +
      8 * snap +
      6 * sniff,
    0.02 +
      0.04 * breath -
      0.24 * peek +
      0.33 * buck -
      0.12 * itch -
      0.27 * strut -
      0.1 * tug +
      0.23 * snap +
      0.18 * sniff,
  );
  const jaw =
    0.76 +
    0.07 * breath -
    0.63 * peek +
    1.01 * itch -
    0.74 * crouch +
    0.24 * buck -
    0.52 * shock -
    0.43 * strut -
    0.67 * snap;
  return {
    t,
    chest,
    head,
    buck,
    crouch,
    itch,
    tug,
    sniff,
    jaw: ease.linear(jaw + 0.44 * sniff),
    lid: Math.max(blink(t, 1.68, 2.76, 3.18, 4.91, 6.49, 7.03), crouch, snap),
    glance: peek,
    smug: strut + holdPose(t, 5.03, 5.21, 5.45, 5.75),
    lift:
      1 -
      holdPose(t, 0.29, 0.44, 1.87, 2.13) -
      holdPose(t, 2.92, 3.22, 6.53, 6.88),
  };
}

function lambFlight(t: number) {
  const fly = ease.linear((t - 1.08) / 0.56);
  const leap = ease.linear((t - 2.72) / 0.44);
  const fall = ease.linear((t - RIP) / 0.53);
  const leave = ease.linear((t - 5.94) / 0.59);
  const rush = 1 - poseProgress(t, CHANGE, 7.19);
  const loft =
    Math.sin(Math.PI * fly) +
    Math.sin(Math.PI * leap) +
    Math.sin(Math.PI * fall) +
    leave;
  const riding = leap - fall;
  const x =
    807 -
    74 * poseProgress(t, 0, 0.28) +
    54 * holdPose(t, 0.31, 0.63, 0.68, 0.91) +
    95 * ease.outQuad(fly) -
    90 * poseProgress(t, 2.45, 2.74) -
    244 * leap +
    121 * poseProgress(t, 3.82, 4.36) +
    132 * ease.outQuad(fall) +
    leave * (593 + 437 * leave);
  const y =
    448 -
    540 * fly * (1 - fly) -
    265 * riding -
    343 * leap * (1 - leap) -
    331 * fall * (1 - fall) -
    825 * leave * (1 - 0.72 * leave);
  const angle =
    2 * Math.PI * poseProgress(t, 1.12, 1.63) +
    0.54 * Math.sin(Math.PI * leap) -
    0.43 * Math.sin(Math.PI * fall) +
    leave * 10;
  if (t >= CHANGE)
    return {
      x: 807 + 1005 * rush * (0.35 + 0.65 * rush),
      y: 448,
      angle: -0.22 * rush,
      loft: 0,
      riding: 0,
    };
  return { x, y, angle, loft, riding };
}

function lambTake(t: number, tug: number) {
  const f = lambFlight(t);
  const trot =
    holdPose(t, 2.37, 2.48, 2.65, 2.85) + holdPose(t, 6.67, 6.89, 7.09, 7.25);
  const bite = holdPose(t, 0.1, 0.26, 0.66, 0.77);
  const brace =
    holdPose(t, 0.67, 0.82, 0.9, 1.11) +
    holdPose(t, 2.48, 2.61, 2.73, 2.84) +
    holdPose(t, 5.51, 5.72, 5.76, 5.96);
  const smash =
    holdPose(t, 0.97, 1.04, 1.1, 1.26) + holdPose(t, 5.84, 5.91, 6, 6.22);
  const land =
    holdPose(t, 1.57, 1.66, 1.7, 1.86) +
    holdPose(t, 3.11, 3.2, 3.23, 3.33) +
    holdPose(t, 7.09, 7.19, 7.23, 7.37);
  const mad = holdPose(t, 2.2, 2.47, 4.17, 4.45);
  const hit = holdPose(t, 4.9, 4.98, 5.04, 5.19);
  const lunge = holdPose(t, 0, 0.22, 0.33, 0.63);
  const recoil = holdPose(t, 4.32, 4.47, 4.75, 4.97);
  const chest = {
    x:
      f.x +
      84 * holdPose(t, 3.27, 3.57, 3.64, 3.82) +
      4 * Math.sin(t * 33) * mad,
    y:
      f.y -
      14 * Math.abs(Math.sin(t * 19)) * trot -
      26 * lunge +
      19 * brace +
      31 * (land + hit) +
      55 * tug * f.riding +
      37 * holdPose(t, 3.91, 4.32, 4.49, 4.92),
    angle: f.angle + 0.23 * bite + 0.26 * smash + 0.39 * tug - 0.36 * hit,
  };
  const bob = Math.sin((t * Math.PI * 12) / REEL);
  const head = attachAt(
    chest,
    -51 - 14 * lunge + 19 * smash + 11 * tug - 15 * hit,
    -62 + 4 * bob + 18 * brace + 33 * hit - 10 * lunge + 6 * tug,
    0.08 +
      0.06 * bob +
      0.11 * bite +
      0.95 * smash +
      0.19 * mad -
      0.34 * f.riding +
      0.32 * recoil -
      0.24 * tug -
      0.55 * hit,
  );
  return {
    t,
    chest,
    head,
    trot,
    bite,
    brace,
    smash,
    mad,
    recoil,
    hit,
    tug,
    land,
    loft: f.loft,
    riding: f.riding,
    lid: Math.max(
      blink(t, 0.31, 1.65, 2.18, 3.14, 3.59, 4.26, 5.61, 7.22),
      smash,
      hit,
    ),
    naked: t >= CHANGE ? 0 : poseProgress(t, KICK, 1.08),
    mouth: attachAt(head, -39, 35),
  };
}

const COLLISION = lambTake(KICK, 0);
const CLAMP = lambTake(RIP, 1).mouth;
const FLICK = ponyTake(5.92, 0);

/** Puddle center and splash onset shared with the falling drop. */
export const GUM_POOL = { x: 633, y: 535, tap: 5.34 };
const RELEASE = 124 / 24;
const gumTip = (mouth: CelJoint) => attachAt(mouth, -18, 27);
// A slow projector can skip the release exposure entirely.
const DETACHED = gumTip(lambTake(RELEASE, 0).mouth);

function gumDrop(t: number, mouth: CelJoint) {
  if (t <= 5.08 || t >= 5.37) return null;
  if (t <= RELEASE) return gumTip(mouth);
  const u = ease.linear((t - RELEASE) / (GUM_POOL.tap - RELEASE));
  return {
    x: DETACHED.x + (GUM_POOL.x - DETACHED.x) * u,
    y: DETACHED.y + (GUM_POOL.y - DETACHED.y) * u * u,
  };
}

function wigOn(pony: ReturnType<typeof ponyTake>) {
  return reflectCel(attachAt(pony.head, -19, -103, -0.12));
}

const RICOCHET = attachAt(wigOn(ponyTake(4.6, 0)), 112, 0, 2 * Math.PI - 0.55);
const FOREHEAD = lambTake(5.23, 0).head;

function bounceGold(t: number, lamb: ReturnType<typeof lambTake>) {
  const brow = attachAt(t < 5.23 ? FOREHEAD : lamb.head, -8, -55, 0.16);
  return tossCel(RICOCHET, brow, ease.linear((t - 4.6) / 0.63), 131);
}

const SNEEZE = 5.73;
const CATCH = 5.96;
const REBOUND = 6.125;
const lip = (head: CelJoint) => reflectCel(attachAt(head, 80, 55));
const RELEASED = lip(ponyTake(SNEEZE, 0).head);
const SHOE = { x: 230, y: 496, angle: 2 * Math.PI };
const PIT = { x: 1160, y: 1710, angle: SHOE.angle };

function whiskers(t: number, head: CelJoint, teeth: CelJoint) {
  const transfer = ease.linear((t - 4.6) / 0.34);
  // Once sneezed off, the curls catch on the planted shoe, then spring into the orchestra pit.
  const turn = (t - SNEEZE) / (CATCH - SNEEZE);
  const coil = holdPose(t, CATCH, 6.05, REBOUND, 6.21);
  let curl: CelJoint;
  if (t <= SNEEZE)
    curl = tossCel(attachAt(teeth, 0, -12), lip(head), transfer, -14);
  else if (t <= REBOUND) curl = tossCel(RELEASED, SHOE, ease.linear(turn), 12);
  else curl = tossCel(SHOE, PIT, (t - REBOUND) / (CHANGE - REBOUND), 420);
  return { curl, transfer, coil };
}

function followWool(
  t: number,
  pony: ReturnType<typeof ponyTake>,
  lamb: ReturnType<typeof lambTake>,
) {
  const launch = t >= CHANGE ? 0 : ease.linear((t - KICK) / 0.64);
  const eject = t >= CHANGE ? 0 : ease.linear((t - 5.92) / 0.62);
  const wig = wigOn(eject > 0 ? FLICK : pony);
  // Freeze the release point through the somersault. The second buck throws both out.
  const wool = tossCel(
    launch === 0 ? lamb.chest : COLLISION.chest,
    wig,
    launch,
    157,
  );
  wool.x += eject * (823 + 627 * eject);
  wool.y -= eject * (197 - 437 * eject);
  wool.angle += Math.PI * 2 * (2 * eject - launch);
  const size = 1 + 0.4 * launch;
  const root = attachAt(wool, 49 * size, -5 * size);
  const torn = t >= RIP && t < CHANGE;
  const teeth = torn
    ? tossCel(
        CLAMP,
        attachAt(wool, 80 * size, 0, Math.PI * 4 - 0.55),
        poseProgress(t, RIP, 4.6),
        -32,
      )
    : lamb.mouth;
  return { wool, size, teeth, torn, root };
}

function cameraTake(t: number, guest: Contestant) {
  const bite = holdPose(t, 0.01, 0.32, 0.63, 0.89);
  const wig = holdPose(t, 1.54, 1.89, 2.11, 2.36);
  const glare = holdPose(t, 2.11, 2.36, 2.6, 2.87);
  const pull = holdPose(t, 2.85, 3.22, 4.43, 4.83);
  const mouth =
    guest === 'king'
      ? holdPose(t, 4.97, 5.29, 5.52, 5.8)
      : holdPose(t, 4.66, 5.05, 5.46, 5.8);
  if (guest === 'barber' && mouth > 0)
    return {
      x: 480 - 91 * pull - 213 * mouth,
      y: 320 - 94 * pull - 67 * mouth,
      z: 1 + 0.34 * pull + 0.64 * mouth,
    };
  const z =
    1 + 0.075 * bite + 0.38 * wig + 0.9 * glare + 0.34 * pull + 0.94 * mouth;
  const x = 480 + 6 * bite - 132 * wig + 220 * glare - 91 * pull + 203 * mouth;
  const y = 320 + 3 * bite - 108 * wig + 67 * glare - 94 * pull + 76 * mouth;
  return { x, y, z };
}

/** Sample one exposure. A fresh ticket walks on only after the previous pair of teeth clears frame. */
export function titleTake(time: number) {
  const t = time % REEL;
  const ticket = ((Math.floor(time / REEL) + (t >= CHANGE ? 1 : 0)) % 99) + 1;
  const tug =
    0.77 * holdPose(t, 3.29, 3.56, 3.63, 3.82) +
    holdPose(t, 3.82, 4.21, RIP, 4.57);
  const guest =
    ticket % 3 === 0 ? 'king' : ticket % 3 === 2 ? 'barber' : 'hungry';
  const sniff =
    guest === 'barber'
      ? holdPose(t, 4.95, 5.1, 5.43, SNEEZE) * (0.75 + 0.25 * Math.sin(t * 37))
      : 0;
  const pony = ponyTake(t, tug, sniff);
  const lamb = lambTake(t, tug);
  const grip = holdPose(t, 3.16, 3.23, 4.57, 4.66);
  const coat = followWool(t, pony, lamb);
  const gold = guest === 'king';
  const teeth = gold && coat.torn && t > 4.6 ? bounceGold(t, lamb) : coat.teeth;
  const moustache =
    guest === 'barber' ? whiskers(t >= CHANGE ? 0 : t, pony.head, teeth) : null;
  return {
    t,
    ticket,
    grip,
    pony,
    lamb,
    drop: gumDrop(t, lamb.mouth),
    camera: cameraTake(t, guest),
    ...coat,
    teeth,
    gold,
    moustache,
  };
}

/** Mutually attached stage pieces sampled at one exposure. */
export type CartoonCel = ReturnType<typeof titleTake>;
