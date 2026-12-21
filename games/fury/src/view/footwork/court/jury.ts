import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Docket } from './docket';

function bailiffs(d: Docket, t: number, x: number, y: number, taut: number) {
  const recoil = ease.outQuad((t - 199) / 12) - ease.inQuad((t - 211) / 18);
  for (let i = 0; i < 6; i++) {
    const judge = d.wigs[i];
    if (!judge) continue;
    const sign = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const enter = ease.outBack((t - 2 - row * 21) / 30);
    const scatter = ease.inQuad((t - 211 - row * 3) / 51);
    const perch =
      sign *
      (Math.min(224, d.edge - 294) +
        295 * (1 - enter) +
        8 * row +
        170 * scatter);
    const strain = 41 * taut - 31 * recoil;
    const cx = perch - sign * strain * (1 - row * 0.33);
    const cy =
      -103 +
      row * 89 +
      0.25 * d.drop +
      7 * Math.sin((t + i * 17) * 0.11) +
      strain -
      53 * recoil +
      265 * scatter;
    const lean = Math.atan2(y - cy, Math.abs(cx - x) + 5);
    const shout = Math.sin(t * 0.2 + i * 1.6);
    stuntPicture(
      judge,
      cx,
      cy,
      (91 + 9 * shout + 22 * taut) * enter,
      sign * (7 * scatter - 0.4 * lean + 0.07 * shout),
      -sign * (1 - 0.1 * shout),
    );
    const rope = d.arms[i];
    if (!rope) continue;
    const dx = cx - sign * 28 - x;
    const dy = cy + 15 - y;
    rope.visible = enter > 0 && t < 235;
    rope.position.set(x, y);
    rope.rotation = Math.atan2(dy, dx);
    rope.scale.set(
      Math.hypot(dx, dy) * 0.01,
      0.78 - 0.24 * taut + 0.18 * recoil,
    );
  }
}

/** Two judges stretch the gallows across the ring. The other four heckle until the snapback. */
export function hungJury(d: Docket, t: number) {
  const a = d.aim(0);
  const b = d.aim(1);
  const c = d.aim(2);
  const ax = a?.x ?? -132;
  const ay = a?.y ?? d.floor - 45;
  const bx = b?.x ?? 152;
  const by = b?.y ?? d.floor - 45;
  const cx = c?.x ?? -145;
  const cy = c?.y ?? d.floor - 55;
  const arrive = ease.outCubic(t / 34);
  const cross = ease.inOutSine((t - 72) / 38);
  const yank = ease.inQuad((t - 146) / 38);
  const lift =
    ease.outQuad((t - 34) / 39) -
    ease.inQuad((t - 79) / 31) +
    ease.outQuad((t - 110) / 37) -
    yank;
  const stretch = ease.outQuad((t - 184) / 7) - ease.outBack((t - 191) / 20);
  const release = ease.inOutSine((t - 197) / 42);
  const x =
    -d.edge +
    (ax + d.edge) * arrive +
    (bx - ax) * cross +
    (cx - bx) * yank -
    62 * release;
  const y =
    ay -
    132 * (1 - arrive) +
    (by - ay) * cross +
    (cy - by) * yank -
    (103 + d.drop * 0.54) * lift +
    24 * stretch -
    (d.floor + 390) * release;
  bailiffs(d, t, x, y, yank + 0.38 * stretch - release);
  for (let i = 0; i < 4; i++) {
    const sign = i % 2 === 0 ? -1 : 1;
    d.defendants[i]?.carry(
      x + sign * 41,
      y - 35 + 62 * Math.floor(i / 2),
      87 - 26 * stretch,
      0.49 * sign,
      11,
      16,
      1.08,
      0,
    );
  }
  stuntPicture(
    d.knot,
    x,
    y,
    116 + 20 * yank,
    0.14 * Math.sin(t * 0.11),
    1.19 + 0.48 * stretch,
  );
  d.splat(2, t - 184, cx, cy, 0.82, 71);
}

function filling(
  d: Docket,
  i: number,
  t: number,
  x: number,
  y: number,
  squash: number,
) {
  const guest = d.defendants[i];
  const strand = d.strands[i];
  if (!guest || !strand) return;
  const age = t - (i < 2 ? 48 : 193);
  const target = guest.marked ? guest : d.aim(guest.strike);
  const dial = ease.linear(age / 18);
  const toward = x + 41 * (i - 1.5);
  const lift = guest.x < 0 ? 103 : 33;
  guest.carry(
    toward,
    y,
    64 - 39 * squash,
    0.11 * Math.sin(t * 0.16 + i),
    18,
    lift,
    1 + 1.2 * squash,
    0,
  );
  strand.visible = false;
  if (!target || age <= -19 || age >= 18 || (!guest.marked && i % 2 === 1))
    return;
  const wind = ease.inQuad((age + 19) / 19);
  const dx = (target.x - toward) * (1 - dial);
  const dy = (target.y - y) * (1 - dial) - 4 * lift * dial * (1 - dial);
  strand.position.set(toward, y);
  strand.rotation = Math.atan2(dy, dx);
  strand.scale.set((Math.hypot(dx, dy) * wind) / 100, 0.64 + 0.4 * dial);
  strand.visible = true;
}

/** Hot cheese lassos both rows. The teeth close over the sandwich at the side of the fighting lane. */
export function pleaBaguette(d: Docket, t: number) {
  const a = d.aim(0);
  const b = d.aim(1);
  const enter = ease.outCubic(t / 48);
  const shift = ease.inOutSine((t - 48) / 58);
  const bite = ease.inCubic((t - 161) / 32);
  const squash = ease.outQuad((t - 193) / 9);
  const chew =
    Math.abs(Math.sin((t - 193) * 0.192)) *
    (1 - ease.linear((t - 218) / 44)) *
    bite;
  const away = ease.inQuad((t - 241) / 56);
  const startX = Math.max(145, Math.min(d.edge - 304, (a?.x ?? 117) + 34));
  const startY = a?.y ?? d.floor - 64;
  const height = d.floor - 169 - Math.min(d.drop * 0.37, 86);
  const lift = ease.outCubic((t - 54) / 39);
  const x =
    d.edge * (1 - enter) +
    startX * enter +
    (171 - startX) * shift +
    7 * chew +
    191 * away;
  const y =
    startY +
    (height - startY) * shift +
    (d.floor - 71 - height) * bite -
    16 * chew -
    (d.floor + 371) * away;
  const turn = 0.51 + 0.06 * Math.sin(t * 0.067);
  const size = 189 + 18 * shift;
  const up = 104 + 64 * (1 - lift) - 71 * bite + 12 * chew;
  stuntPicture(d.sack, x, y + 38, size * 0.75, turn, 1.44);
  for (let i = 0; i < 4; i++) filling(d, i, t, x, y, squash);
  stuntPicture(
    d.bread,
    x + 12 * (1 - bite),
    y - up,
    (size * 0.75 - 15 * chew) * lift,
    turn + 0.14 * (1 - bite),
    1.46,
  );
  const grin = ease.outBack((t - 87) / 41);
  stuntPicture(
    d.moustache,
    x - 17,
    y - up + 34 - 26 * chew,
    (143 + 39 * chew + 17 * bite) * grin,
    -0.13 + 0.21 * chew,
    1.05 - 0.19 * chew,
  );
  d.splat(1, t - 193, b?.x ?? x, b?.y ?? y, 0.83, -26);
}
