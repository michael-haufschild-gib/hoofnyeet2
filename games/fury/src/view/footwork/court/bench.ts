import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Docket } from './docket';

function tack(
  d: Docket,
  t: number,
  x: number,
  y: number,
  punch: number,
  shock: number,
) {
  const swing = ease.outCubic((t - 71) / 44);
  const jab =
    Math.sin((t - 167) * 0.34) * (1 - ease.outQuad((t - 167) / 26)) * punch;
  const high = (203 + 13 * jab - 43 * shock) * swing;
  const angle = 0.63 * (1 - punch) + 0.16 * jab + 0.23 * shock;
  const dx = (18 * high) / 288;
  const dy = (137 * high) / 288;
  const tipX = x + 82 * (1 - punch);
  const tipY = y - 94 * (1 - punch) - 244 * (1 - swing);
  stuntPicture(
    d.pin,
    tipX - dx * Math.cos(angle) + dy * Math.sin(angle),
    tipY - dx * Math.sin(angle) - dy * Math.cos(angle),
    high,
    angle,
    1,
  );
}

function pinDown(d: Docket, x: number, y: number, press: number, tilt: number) {
  d.defendants[0]?.carry(
    x - 16,
    y - 33 + 7 * press,
    84 - 38 * press,
    tilt - 0.14,
    9,
    8,
    1 + press,
    0,
  );
  for (let i = 1; i < 3; i++) {
    const side = i === 1 ? -1 : 1;
    d.defendants[i]?.carry(
      x + side * 32,
      y + 3 - 9 * press,
      61 - 34 * press,
      tilt + side * 0.19,
      9,
      4,
      1 + 1.65 * press,
      0,
    );
  }
}

/** The rolled summons sweeps the front row off its feet. The nail leads the paperwork through the rest. */
export function summons(d: Docket, t: number) {
  const first = d.aim(0);
  const last = d.aim(1);
  const enter = ease.outQuad(t / 46);
  const rise = ease.outBack((t - 46) / 59);
  const open = 0.19 + 0.81 * ease.outBack((t - 42) / 42);
  const punch = ease.inCubic((t - 137) / 30);
  const shock = ease.outQuad((t - 167) / 7) - ease.outBack((t - 174) / 21);
  const press = ease.outQuad((t - 167) / 8);
  const out = ease.inQuad((t - 220) / 47);
  const startX = first?.x ?? -139;
  const startY = first?.y ?? d.floor - 47;
  const endX = last?.x ?? -147;
  const endY = last?.y ?? d.floor - 46;
  const lift = Math.min(3, d.floor - 242);
  const x =
    -d.edge +
    (startX + d.edge) * enter +
    (-147 - startX) * rise +
    (endX + 147) * punch -
    112 * out;
  const y =
    startY -
    118 * (1 - enter) +
    (lift - startY) * rise +
    (endY - lift) * punch +
    (d.floor - 11 - endY) * press -
    (d.floor + 270) * out;
  const tilt = -0.33 + 0.4 * open - 0.14 * punch - 0.36 * out;
  const high = (180 + 94 * rise) * (1 - 0.14 * shock);
  const drift = Math.min(38, Math.max(-37, -162 - x)) * punch;
  stuntPicture(
    d.warrant,
    x + drift,
    y - 68 * rise - 24 * press,
    high * open,
    tilt,
    1 / open,
  );
  pinDown(d, x, y, press, tilt);
  tack(d, t, x, y, punch, shock);
  d.splat(1, t - 167, endX, endY + (d.floor - 13 - endY) * press, 0.91, 57);
}

function judgement(
  d: Docket,
  t: number,
  x: number,
  y: number,
  shock: number,
  exit: number,
) {
  const toss = ease.outCubic((t - 72) / 65);
  const slam = ease.inQuad((t - 128) / 43);
  const high = 222 * toss * (1 - 0.29 * shock);
  const angle = 0.72 * (1 - slam) - 0.035 * shock + exit * 0.8;
  const deskX = -153 + (x + 153) * slam;
  const top = 41 - Math.min(52, d.drop * 0.18) - (1 - toss) * 293;
  const bottom = top + (y - top) * slam;
  const judge = d.wigs[0];
  const dx = (107 * high) / 288;
  const cx = deskX + dx * Math.sin(angle);
  const cy = bottom - dx * Math.cos(angle);
  const jolt = ease.outQuad((t - 171) / 14) - ease.inOutSine((t - 185) / 38);
  if (judge)
    stuntPicture(
      judge,
      cx + 33 * (1 - slam) - 45 * jolt,
      cy - high * 0.41 - 81 * jolt - 41 * exit,
      146 * toss,
      angle - 0.13 + 2 * Math.PI * ease.inOutSine((t - 174) / 48),
    );
  stuntPicture(d.bench, cx, cy, high, angle, 1.16 + 0.33 * shock);
}
/** Two bounces of a hardback. Then the entire bench comes down on the book, guests and all. */
export function benchPress(d: Docket, t: number) {
  const first = d.aim(0);
  const second = d.aim(1);
  const third = d.aim(2);
  const pounce = ease.outQuad(t / 38);
  const skip = ease.smoothstep((t - 38) / 36);
  const jump = ease.outQuad((t - 74) / 41);
  const roll = ease.inOutSine((t - 89) / 74);
  const slam = ease.inQuad((t - 132) / 39);
  const press = ease.outQuad((t - 171) / 6);
  const shock = press - ease.outBack((t - 177) / 24);
  const exit = ease.inQuad((t - 230) / 44);
  const ax = first?.x ?? 135;
  const bx = second?.x ?? 203;
  const cx = third?.x ?? 144;
  const ay = first?.y ?? d.floor - 46;
  const by = second?.y ?? d.floor - 48;
  const cy = third?.y ?? d.floor - 46;
  const x =
    d.edge +
    (ax - d.edge) * pounce +
    (bx - ax) * skip +
    (155 - bx) * jump +
    (cx - 155) * slam +
    exit * d.edge;
  const y =
    ay -
    170 * (1 - pounce) +
    (by - ay) * skip -
    72 * Math.sin(skip * Math.PI) +
    (43 - by) * jump +
    (cy - 43) * slam +
    (d.floor - 15 - cy) * press -
    100 * exit;
  const tip = (1 - pounce) * 5.83 - 0.7 * skip + 7 * roll + exit * 1.5;
  const compress = 1 - 0.77 * press;
  stuntPicture(
    d.book,
    x,
    y,
    (151 + 48 * jump) * compress,
    tip,
    (1 + 0.22 * jump) / compress,
  );
  for (let i = 0; i < 3; i++) {
    const off = i - 1;
    d.defendants[i]?.carry(
      x + off * (58 + 23 * press),
      y - 12,
      69 * compress + 7,
      off * 0.23 * compress,
      13,
      i < 2 ? 26 : 0,
      1 / compress,
      0,
    );
  }
  judgement(d, t, x, y, shock, exit);
  d.splat(2, t - 171, cx, cy + (d.floor - 10 - cy) * press, 1, -81);
}
