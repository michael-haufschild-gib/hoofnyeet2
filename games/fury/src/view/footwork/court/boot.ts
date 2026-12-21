import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Docket } from './docket';

function verdict(d: Docket, t: number, x: number, floor: number) {
  const age = t - 179;
  const splat = ease.outQuad(age / 6);
  const exit = ease.inQuad((age - 18) / 30);
  for (let i = 0; i < 4; i++) {
    const offset = i - 1.5;
    d.defendants[i]?.carry(
      x + offset * (53 + 44 * exit),
      floor - 11 + offset * offset * 2 + 180 * exit,
      (68 - 56 * splat) * (1 - exit),
      0.06 * offset,
      5,
      0,
      1 + 6.3 * splat,
      0,
    );
  }
  d.splat(0, age, x, floor - 6, 1.13, 76);
  const crack = d.crack;
  crack.visible = age >= 0;
  crack.position.set(x, floor);
  crack.scale.set(
    (0.55 + 0.45 * splat) * (1 - ease.inQuad((age - 46) / 27)),
    0.78,
  );
}

function evidence(
  d: Docket,
  t: number,
  peel: number,
  wide: number,
  scale: number,
) {
  const { x, y, rotation } = d.sole;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  for (let i = 0; i < 2; i++) {
    const part = d.organs[i];
    if (!part) continue;
    const sign = i === 0 ? -1 : 1;
    const tug =
      25 *
      Math.sin((t - 213) * 0.138 + sign * 0.5) *
      (1 - ease.inQuad((t - 216) / 56));
    const dx = sign * wide * 0.233;
    const dy = (19 + tug) * peel * scale;
    const bounce = 1 + 0.08 * Math.sin(t * 0.24);
    stuntPicture(
      part,
      x + dx * cos - dy * sin,
      y + dy * cos + dx * sin,
      112 * peel * bounce * scale,
      rotation + sign * 0.16 + tug * 0.009,
      sign / bounce,
    );
  }
}

function tread(
  d: Docket,
  t: number,
  x: number,
  y: number,
  hang: number,
  press: number,
) {
  const peel = ease.inOutSine((t - 204) / 28);
  const roll =
    ease.inOutSine((t - 71) / 28) - ease.inOutSine((t - 128) / 22) + peel;
  const twist = Math.sin((t - 90) * 0.044) * 0.19 - 0.12;
  const face = 285 + 68 * hang + 20 * Math.sin(t * 0.09);
  // Only the rebounding shoe peels away. The victims and the crack stay on the floor.
  const tuck = peel * press;
  const scale = 1 - 0.32 * tuck;
  const wide = (257 + (face * 1.05 - 257) * roll) * scale;
  const tall = face * roll * scale;
  const center = x + 26 * peel - 132 * tuck;
  const up = y - 92 * hang * roll + 6 * peel - (17 + d.drop * 0.455) * tuck;
  // The bottom rotates into view around its long axis, so its width survives an edge-on pose.
  stuntPicture(
    d.sole,
    center,
    up,
    tall < 0.01 ? 0 : tall,
    twist * roll,
    wide / Math.max(tall, 0.01),
  );
  evidence(d, t, d.held(0) ? peel : 0, wide, scale);
  stomp(d, t, center, up, roll, scale);
}

function loadSock(d: Docket, t: number, wobble: number, upper: number) {
  const boot = d.boot;
  const turn = boot.rotation;
  const enter = ease.outCubic(t / 48);
  const insert = ease.inCubic((t - 14) / 29);
  const tuck = ease.linear((t - 35) / 10);
  const lift = -75 * (1 - insert) + 120 * (1 - tuck) * enter;
  const ankleX = -46 * boot.scale.x;
  const ankleY = -95 * boot.scale.y;
  const x = boot.x + ankleX * Math.cos(turn) - ankleY * Math.sin(turn);
  const y = boot.y + ankleY * Math.cos(turn) + ankleX * Math.sin(turn);
  const angle = 0.24 + 0.19 * wobble + turn;
  const tall = 138 * enter * upper;
  const across = 138 * enter * (0.83 + 0.17 * upper);
  // Lock the painted toe to the opening in the leather as the shaft folds away.
  const dx = -0.1 * across;
  const dy = 0.32 * tall;
  stuntPicture(
    d.sock,
    x - dx * Math.cos(angle) + dy * Math.sin(angle),
    y + lift - dy * Math.cos(angle) - dx * Math.sin(angle),
    tall,
    angle,
    -across / Math.max(0.01, tall),
  );
}

function stomp(
  d: Docket,
  t: number,
  x: number,
  y: number,
  roll: number,
  fit: number,
) {
  const upper = 1 - roll;
  if (upper < 0.001) {
    d.sock.visible = d.boot.visible = false;
    return;
  }
  const insert = ease.inCubic((t - 14) / 29);
  const crush = ease.outCubic((t - 179) / 5) - ease.outBack((t - 184) / 22);
  const wobble =
    Math.sin((t - 44) * 0.27) * (1 - ease.linear((t - 44) / 38)) * insert;
  const lift = 1 - ease.smoothstep((t - 154) / 25);
  const turn =
    (-0.15 * lift + 0.16 * wobble + 0.16 * crush) * upper +
    d.sole.rotation * roll;
  const scale = (1 - 0.23 * crush) * fit;
  const height = 242 * scale * upper;
  const soleY = height * (114 / 288);
  stuntPicture(
    d.boot,
    x + soleY * Math.sin(turn),
    y - soleY * Math.cos(turn),
    height,
    turn,
    (-1.09 * (1 + 0.42 * crush) * (1 - 0.18 * roll)) / upper,
  );
  loadSock(d, t, wobble, upper);
}

function footprint(d: Docket, t: number) {
  const lead = d.aim(0);
  if (!lead) return -147;
  let lo = lead.x;
  let hi = lead.x;
  for (const who of d.defendants) {
    if (!who.struck) continue;
    lo = Math.min(lo, who.x);
    hi = Math.max(hi, who.x);
  }
  const stamp = Math.min(-109, Math.max(236 - d.edge, (lo + hi) * 0.5 - 12));
  return -147 + (stamp + 147) * ease.smoothstep((t - 139) / 37);
}

function rebound(i: number, travel: number) {
  const bounce = travel < 0.71 ? travel / 0.71 : (travel - 0.71) / 0.29;
  const high = (43 + ((i * 37) % 65)) * (travel < 0.71 ? 1 : 0.21);
  return 4 * high * bounce * (1 - bounce);
}

function pavement(d: Docket, t: number, x: number, lift: number) {
  const age = t - 179;
  const light =
    ease.smoothstep((t - 105) / 50) * (1 - ease.outQuad((age - 22) / 40));
  d.shadow.visible = light > 0;
  d.shadow.position.set(x, d.floor);
  d.shadow.alpha = light * (1 - lift * 0.66);
  d.shadow.scale.set((1.04 - 0.56 * lift) * light, 1 - 0.45 * lift);
  for (let i = 0; i < d.stones.length; i++) {
    const chip = d.stones[i];
    if (!chip) continue;
    const travel = ease.linear((age - 2 - (i % 3)) / (33 + ((i * 11) % 23)));
    chip.visible = travel > 0 && travel < 1;
    if (!chip.visible) continue;
    const sign = i % 2 === 0 ? -1 : 1;
    const path = 1.4 * travel - 0.4 * travel * travel;
    chip.position.set(
      x + sign * (66 + (73 + 17 * i) * path),
      d.floor - rebound(i, travel),
    );
    chip.scale.set(
      (0.55 + (i % 3) * 0.21) * (1 - ease.inQuad((travel - 0.75) / 0.25)),
    );
    chip.rotation = sign * 8 * travel;
  }
}

/** Wind-up, load the leg, show the tread, drop the heel and peel the evidence off the floor. */
export function bootOfJustice(d: Docket, t: number, press: number) {
  const approach = ease.outCubic(t / 48);
  const hang = ease.inOutSine((t - 51) / 52) - ease.inOutSine((t - 123) / 31);
  const load = ease.inOutSine((t - 45) / 91);
  const land = ease.inCubic((t - 146) / 33);
  const peel = ease.outBack((t - 201) / 41);
  const leave = ease.inQuad((t - 253) / 31);
  const mark = footprint(d, t);
  const x =
    mark + (-40 - mark) * hang + (-73 - mark) * peel - 37 * (1 - approach);
  const target = d.aim(0);
  const touch = target
    ? Math.min(d.floor, target.y + Math.min(18, target.tall * 0.22))
    : d.floor;
  const flatten = ease.outQuad((t - 179) / 5);
  const lift = 76 * load + 161 + d.drop * 0.28;
  const y =
    d.floor -
    lift * (1 - land) -
    279 * (1 - approach) +
    (touch - d.floor) * land * (1 - flatten) -
    (243 + d.drop * 0.75) * peel -
    311 * leave;
  pavement(d, t, mark, 1 - land);
  tread(d, t, x, y, hang, press);
  verdict(d, t, mark, d.floor);
}
