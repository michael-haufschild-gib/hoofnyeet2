import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Docket } from './docket';

function path(t: number, x: number, y: number, size: number, d: Docket) {
  for (let i = 0; i < 6; i++) {
    const wig = d.wigs[i];
    if (!wig) continue;
    const dir = i % 2 === 0 ? -1 : 1;
    const index = Math.floor(i / 2);
    const arrive = ease.outBack((t - index * 26 - 4) / 34);
    const shot = ease.inQuad((t - 202 - index * 4) / 48);
    const jump = 10 * Math.sin((t + i * 11) * 0.11);
    const dx = dir * (87 + 17 * index + 255 * (1 - arrive) + 140 * shot);
    const dy = 89 * (index - 1) - 132 * shot + 200 * shot * shot;
    const twitch = 0.11 * Math.sin((t + 23 * i) * 0.19);
    stuntPicture(
      wig,
      x + dx,
      y + dy + jump,
      arrive * size,
      -dir * twitch + dir * shot * 7,
      -dir,
    );
  }
}

/** The knot catches successive defendants like an elastic slingshot. Six judges disapprove in harmony. */
export function hungJury(d: Docket, t: number) {
  const left = ease.outQuad(t / 34);
  const right = ease.inOutQuad((t - 54) / 56);
  const yank = ease.inCubic((t - 147) / 37);
  const shock = ease.outQuad((t - 184) / 7) - ease.outBack((t - 191) / 21);
  const release = ease.outCubic((t - 199) / 38);
  const x =
    -d.edge * (1 - left) - 117 * left + 214 * right - 179 * yank + 48 * release;
  const floor = 128 + d.drop;
  const y =
    floor * 0.57 -
    (96 + floor * 0.25) * Math.sin(right * Math.PI) +
    0.43 * floor * yank +
    18 * shock -
    (floor + 382) * release;
  const size = 79 + 15 * Math.sin(t * 0.08) + 20 * yank;
  path(t, x, y - 46, size, d);
  for (let i = 0; i < 2; i++) {
    const rope = d.arms[i];
    if (!rope) continue;
    const post = (i === 0 ? -1 : 1) * Math.min(255, d.edge - 45);
    const rise = -155 - y;
    rope.position.set(x, y);
    rope.rotation = Math.atan2(rise, post - x);
    rope.scale.set(Math.hypot(post - x, rise) * 0.01, 1.1 - 0.4 * yank);
    rope.visible = t < 228;
  }
  for (let i = 0; i < 4; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    d.defendants[i]?.carry(
      x + side * 39,
      y - 31 + 51 * Math.floor(i / 2),
      88 - 22 * shock,
      0.44 * side,
      17,
      46,
      1.1,
    );
  }
  stuntPicture(
    d.knot,
    x,
    y,
    139 + 20 * yank,
    0.18 * Math.sin(t * 0.11),
    1.15 + 0.35 * shock,
  );
  d.spray.burst(t - 184, x, floor, 0.81, 70);
}

/** Two fresh loaves clap shut around the witnesses. The moustache bites the bread and takes the rest. */
export function pleaBaguette(d: Docket, t: number) {
  const enter = ease.outCubic(t / 48);
  const shift = ease.inOutSine((t - 48) / 46);
  const bite = ease.inCubic((t - 159) / 34);
  const chew =
    Math.abs(Math.sin((t - 193) * 0.192)) *
    (1 - ease.linear((t - 218) / 44)) *
    bite;
  const away = ease.inQuad((t - 245) / 52);
  const x = d.edge * (1 - enter) + 117 * enter - 110 * shift;
  const floor = 121 + d.drop;
  const y = floor - 75 * shift + 75 * bite - (floor + 394) * away;
  const lofty = ease.outCubic((t - 62) / 43);
  const size = 245 + 88 * shift;
  const squash = ease.outQuad((t - 193) / 6);
  const width = 1 + 1.2 * squash;
  const turn = 0.45 + 0.1 * Math.sin(t * 0.045);
  stuntPicture(d.sack, x, y + 37 - 8 * chew, size * 0.77, turn, 1.12);
  for (let i = 0; i < 4; i++)
    d.defendants[i]?.carry(
      x + (i - 1.5) * 59,
      y - 8,
      72 - 49 * squash,
      0.14 * Math.sin(t * 0.19 + i),
      15,
      87,
      width,
    );
  const altitude = y - 146 - 87 * (1 - lofty) + 123 * bite - 21 * chew;
  stuntPicture(
    d.bread,
    x + 28 * (1 - bite),
    altitude,
    (size * 0.8 - 20 * chew) * lofty,
    turn + 0.21 * (1 - bite),
    1.15,
  );
  const grin = ease.outBack((t - 101) / 42);
  const gobble = 148 + 125 * bite + 58 * chew;
  stuntPicture(
    d.moustache,
    x,
    y - 118 + 102 * bite,
    gobble * grin,
    -0.09 + chew * 0.16,
    1.12 - 0.29 * chew,
  );
  d.spray.burst(t - 193, x, y, 0.89);
}
