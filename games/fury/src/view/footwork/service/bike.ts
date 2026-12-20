import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Chapel } from './chapel';

function splash(d: Chapel, t: number, x: number, y: number) {
  const pulse = ease.outQuad(t / 21) * (1 - ease.inQuad((t - 23) / 42));
  for (let i = 0; i < d.jets.length; i++) {
    const jet = d.jets[i];
    if (!jet) continue;
    const sign = i === 0 ? -1 : 1;
    jet.visible = t > 0 && pulse > 0;
    jet.position.set(x + sign * 21, y + 22 * pulse);
    jet.scale.set(sign * (1.35 * pulse), 2.08 * pulse);
    jet.rotation = sign * (ease.linear(t / 76) * 1.38 - 0.82);
  }
}

/** The brick skips off the font, then cannonballs through the surface. */
export function baptism(d: Chapel, t: number) {
  const enter = ease.outCubic(t / 47);
  const first = ease.inOutQuad((t - 51) / 69);
  const wind = ease.inOutCubic((t - 123) / 30);
  const slam = ease.inCubic((t - 156) / 28);
  const leave = ease.inQuad((t - 245) / 42);
  const shock = ease.outCubic((t - 184) / 7) - ease.outBack((t - 191) / 27);
  const x = -121 - d.edge * (1 - enter) + 215 * first;
  const y = 63 + d.drop + 29 * shock + 287 * leave;
  const hop = Math.sin(first * Math.PI);
  const lip = y - 62;
  const bounce = lip - 83 * hop;
  stuntPicture(
    d.font,
    x,
    y - 83 * hop,
    212 - 41 * shock,
    0.09 * Math.sin(2 * Math.PI * first),
    1.15 + 0.22 * shock,
  );
  const px = x - 281 * (1 - first) + 32 * wind - 25 * slam;
  const py = bounce - 132 - (112 + d.drop) * wind + (266 + d.drop) * slam;
  stuntPicture(
    d.brick,
    px,
    py,
    (128 + 66 * wind - 77 * slam) * ease.linear((t - 29) / 21),
    -0.29 + wind * 0.1 + 1.41 * slam,
  );
  for (let i = 0; i < 5; i++) {
    const frog = ease.outQuad((t - 184 - i * 1.5) / 52);
    const offset = i - 2;
    const dy = 333 * 4 * frog * (frog - 1);
    d.pews[i]?.carry(
      x + offset * (36 + 61 * frog),
      bounce + dy + 273 * frog * frog,
      68 + 31 * frog,
      0.27 * offset + frog * offset * 4,
      20,
      128,
    );
  }
  splash(d, t - 184, x, lip);
}

const PEDALS = [32, 66, 102, 143, 198];

function expel(d: Chapel, i: number, t: number, x: number, y: number) {
  const since = t - (PEDALS[i] ?? 0);
  const orbit = ease.linear(since / 25);
  const launch = ease.inQuad((since - 25) / 61);
  const sign = i % 2 === 0 ? -1 : 1;
  const roll = sign * (Math.PI * (1.43 + orbit * 1.82));
  const r = 65 + 17 * orbit;
  const across = x + Math.cos(roll) * r + sign * 267 * launch;
  const height = y + Math.sin(roll) * r - (174 + d.drop * 0.34) * launch;
  d.pews[i]?.carry(
    across,
    height,
    77 * (1 - launch * 0.38),
    roll + launch * 7,
    8,
    38,
  );
}

/** The pedal drives a real chain of five ejections before launching the rider. */
export function exorcism(d: Chapel, t: number) {
  const arrive = ease.outCubic(t / 32);
  const lift = ease.inQuad((t - 198) / 92);
  const wheel = ease.outCubic((t - 198) / 29);
  const sprint = 0.072 * t + 0.00059 * t * t;
  const x =
    -41 -
    d.edge * (1 - arrive) +
    82 * ease.inOutSine((t - 56) / 87) -
    193 * lift;
  const y = 54 + d.drop - 13 * wheel + 413 * lift;
  const ride = 13 * Math.sin(sprint);
  const launch = ease.outQuad((t - 198) / 47);
  const toss = ease.inQuad((t - 245) / 55);
  const rise = (219 + d.drop) * launch;
  const roll = 0.045 * Math.sin(sprint) + 0.3 * lift;
  const lean = 0.11 * Math.sin(sprint - 0.4);
  stuntPicture(d.cycle, x, y, 241, roll);
  const hubX = x + 14;
  const hubY = y + 24 + roll * 15;
  const riderX = x - 61 + lean * 89 - 160 * launch;
  const riderY = y - 126 + ride - rise + 222 * toss;
  stuntPicture(
    d.demon,
    riderX,
    riderY,
    155 + 42 * launch,
    -0.13 + lean - 3.3 * launch + 6 * toss,
  );
  for (let i = 0; i < 5; i++) expel(d, i, t, hubX, hubY);
  stuntPicture(
    d.wheel,
    hubX + 193 * wheel,
    hubY - 140 * wheel,
    119 + 54 * wheel,
    sprint,
  );
  d.spray.burst(t - 198, hubX, hubY, 0.76);
}
