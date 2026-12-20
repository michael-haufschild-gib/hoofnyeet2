import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Docket } from './docket';

/** A scroll catches the first witness. The ceremonial horseshoe nail pins the rest to the same affidavit. */
export function summons(d: Docket, t: number) {
  const enter = ease.outCubic(t / 46);
  const open = ease.outBack((t - 28) / 50);
  const swell = ease.outCubic((t - 78) / 56);
  const punch = ease.inCubic((t - 144) / 23);
  const shock = ease.outQuad((t - 167) / 7) - ease.outBack((t - 174) / 23);
  const gone = ease.inQuad((t - 230) / 38);
  const floor = d.drop + 157;
  const x = -97 - (1 - enter) * d.edge + 40 * swell;
  const y =
    -28 +
    62 * enter -
    74 * swell +
    (floor - 114) * punch +
    11 * shock +
    457 * gone;
  const size = (177 + 109 * swell) * (1 - 0.06 * shock);
  const tilt = -0.33 + open * 0.45 - 0.23 * punch + gone * 0.9;
  stuntPicture(
    d.warrant,
    x,
    y,
    size * (0.17 + 0.83 * open),
    tilt,
    1 / (0.17 + 0.83 * open),
  );
  const press = ease.inOutSine((t - 167) / 12);
  d.defendants[0]?.carry(
    x - 7,
    y - 16 + 31 * press,
    85 - 43 * press,
    tilt - 0.14,
    41,
    138,
    1 + press,
  );
  for (let i = 1; i < 3; i++) {
    const sign = i === 1 ? -1 : 1;
    d.defendants[i]?.carry(
      x - 12 + 43 * sign,
      y + 48,
      61 - 40 * press,
      tilt + sign * 0.19,
      12,
      41,
      1 + 1.3 * press,
    );
  }
  const shake =
    Math.sin((t - 167) * 0.4) * (1 - ease.linear((t - 167) / 32)) * punch;
  const drop = ease.outCubic((t - 79) / 38);
  const pinX = x + 105 * (1 - punch) + 14 * shake;
  const pinY = y - 165 + 119 * punch - 215 * (1 - drop);
  const nail = 182 + 20 * drop - 40 * shock;
  stuntPicture(
    d.pin,
    pinX,
    pinY,
    nail * drop,
    0.65 * (1 - punch) + shake * 0.13,
  );
  d.spray.burst(t - 167, x - 7, y + 52, 0.87, 44);
}

/** The judge serves a spinning law book, then flings the entire bench over it. */
export function benchPress(d: Docket, t: number) {
  const pounce = ease.outCubic(t / 38);
  const catchBook = ease.outQuad((t - 38) / 36);
  const jump = ease.outCubic((t - 74) / 42);
  const slam = ease.inQuad((t - 119) / 52);
  const relief = ease.outQuad((t - 171) / 6) - ease.outBack((t - 177) / 26);
  const gone = ease.inQuad((t - 230) / 44);
  const floor = d.drop + 166;
  const x = 97 + (d.edge - 97) * (1 - pounce) + 53 * catchBook - 79 * jump;
  const y =
    -67 +
    (floor - 7) * pounce -
    37 * catchBook -
    138 * Math.sin(jump * 3.14) +
    66 * slam +
    16 * relief +
    410 * gone;
  const roll =
    (1 - pounce) * 5.62 - catchBook * 0.82 + jump * 0.66 + gone * 1.5;
  const compress = 1 - 0.76 * slam;
  stuntPicture(
    d.book,
    x,
    y,
    (182 + 34 * jump) * compress,
    roll,
    (1 + jump * 0.19) / compress,
  );
  for (let i = 0; i < 3; i++) {
    const sign = i - 1;
    d.defendants[i]?.carry(
      x + sign * 89,
      y + 1 - 43 * (1 - slam),
      74 * compress + 6,
      sign * 0.34 * compress,
      14,
      66,
      1 / compress,
    );
  }
  const toss = ease.outCubic((t - 70) / 64);
  const judgeY = -121 - (1 - toss) * 288 + (floor + 17) * slam + 62 * gone;
  const judgeX = -169 + 249 * slam;
  const judge = d.wigs[0];
  if (judge)
    stuntPicture(
      judge,
      judgeX + 30 * (1 - slam),
      judgeY - 24 * relief - 22 * Math.sin(Math.PI * slam) + 366 * gone,
      146 * toss,
      -0.24 + 0.63 * slam + gone * 4,
    );
  const tip = 0.58 * (1 - slam) - 0.05 * relief;
  stuntPicture(
    d.bench,
    judgeX,
    judgeY + 94 + 385 * gone,
    222 * toss * (1 - 0.21 * relief),
    tip,
    1.19 + 0.28 * relief,
  );
  d.spray.burst(t - 171, x, floor - 9, 1, -81);
}
