import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { officeScraps, type Office } from './desk';

const CUTS = [35, 92, 92, 186, 186] as const;

function dismissal(set: Office, tick: number) {
  const display = ease.outBack((tick - 186) / 39);
  const exit = ease.inQuad((tick - 245) / 46);
  for (let i = 0; i < CUTS.length; i++) {
    const at = CUTS[i],
      paper = set.slips[i],
      who = set.crowd[i];
    if (at === undefined || !paper || !who) continue;
    const issue = ease.outBack((tick - at) / 32);
    const dx = i - 2;
    const from = -97 - i * 24;
    const x = from + (dx * 78 - 55 - from) * issue + exit * dx * 158;
    const y =
      78 +
      set.drop * 0.66 * (1 - issue) +
      (-168 + 23 * dx * dx) * issue -
      352 * exit;
    const angle = dx * 0.33 + 0.3 * (1 - issue) + exit * dx;
    const size = (96 + 63 * display) * issue;
    stuntPicture(paper, x, y, size, angle);
    who.carry(x - size * 0.05, y + size * 0.26, size * 0.38, angle, 24, 136);
  }
}

function saw(
  set: Office,
  x: number,
  y: number,
  latchX: number,
  latchY: number,
  tick: number,
) {
  const dx = x - latchX,
    dy = y - latchY;
  set.arm.visible = true;
  set.arm.position.set(latchX, latchY);
  set.arm.rotation = Math.atan2(dy, dx);
  set.arm.scale.x = Math.sqrt(dx * dx + dy * dy) / 100;
  stuntPicture(set.blade, x, y, 178, tick * -0.12);
}

/** Five dismissal notices come straight off a steel cutter mounted on the robot's claw. */
export function jobVacancy(set: Office, tick: number) {
  const enter = ease.outQuad(tick / 35);
  const punch = ease.linear((tick - 35) / 57);
  const turn = ease.linear((tick - 92) / 94);
  const recoil = ease.outBack((tick - 186) / 34);
  const go = ease.inQuad((tick - 239) / 47);
  const exert = Math.sin(Math.PI * punch) + Math.sin(Math.PI * turn);
  const rx = set.edge - (set.edge - 149) * enter + 25 * exert + set.edge * go;
  const ry = 17 + 29 * exert + set.drop * 0.43 * (1 - recoil);
  const tilt = 0.22 - 0.46 * exert;
  const size = 259;
  stuntPicture(set.worker, rx, ry, size, tilt, -1);
  const hingeX = rx - 85 * Math.cos(tilt) + 29 * Math.sin(tilt);
  const hingeY = ry - 85 * Math.sin(tilt) - 29 * Math.cos(tilt);
  const x =
    hingeX +
    (-100 - 49 * punch - 49 * turn + 222 * recoil - hingeX) * enter +
    go * set.edge;
  const y = 61 + set.drop * (1 - recoil) - 179 * exert + 15 * recoil;
  saw(set, x, y, hingeX, hingeY, tick);
  dismissal(set, tick);
  const cut = tick >= 186 ? 186 : tick >= 92 ? 92 : 35;
  officeScraps(set, tick - cut, -106 - cut * 0.5, 60 + set.drop, 0xff79a3);
}

function wrap(set: Office, tick: number, x: number, y: number) {
  const exit = ease.inQuad((tick - 253) / 45);
  for (let i = 0; i < set.bands.length; i++) {
    const band = set.bands[i];
    if (!band) continue;
    const wrap = ease.inOutQuad((tick - 51 - i * 21) / 23);
    const dir = i % 2 === 0 ? 1 : -1;
    const size = 1.34 - Math.abs(i - 3) * 0.16;
    const centre = dir * (1 - wrap) * 110 * size;
    band.visible = wrap > 0.04;
    band.position.set(
      x + centre + exit * dir * 305,
      y + 114 - i * 36 - 311 * exit,
    );
    band.rotation = dir * (0.1 + 0.38 * (1 - wrap) + exit);
    band.scale.set(size * wrap, 1.05);
  }
}

function belt(set: Office, tick: number, x: number, y: number) {
  const run = ease.linear((tick - 54) / 141);
  const orbit = run * Math.PI * 3;
  const leave = ease.inQuad((tick - 233) / 61);
  const side = Math.cos(orbit);
  const rx =
    x -
    (164 + x * side) * side -
    set.edge * (1 - ease.outCubic(tick / 51)) +
    29 * leave;
  const ry = y + 106 - run * 199 - 77 * Math.sin(orbit) + 492 * leave;
  const dx = rx - x,
    dy = ry - y;
  set.feed.visible = tick > 54;
  set.feed.position.set((x + rx) / 2, (y + ry) / 2);
  set.feed.scale.set(Math.sqrt(dx * dx + dy * dy) / 213, 0.83);
  set.feed.rotation = Math.atan2(dy, dx);
  stuntPicture(set.roll, rx, ry, 184, orbit * 0.5 - 1);
}

function terms(set: Office, tick: number, x: number, y: number) {
  const reveal = ease.outBack((tick - 180) / 51);
  for (let i = 0; i < 5; i++) {
    const dx = i % 2 === 0 ? -1 : 1;
    const ty = y + 93 - i * 39;
    set.crowd[i]?.carry(
      x + dx * (151 - 17 * reveal),
      ty,
      96,
      dx * (0.32 - reveal * 0.76),
      25,
      110,
    );
  }
}

/** A roll of legalese winds around the flock from the feet up. One eye still reads the small print. */
export function termsAndConditions(set: Office, tick: number) {
  const lift = ease.outCubic((tick - 54) / 75);
  const reveal = ease.outBack((tick - 195) / 37);
  const leave = ease.inQuad((tick - 249) / 50);
  const x = -78 + 67 * lift - 17 * reveal;
  const y = set.drop * 0.94 * (1 - lift) + 13;
  terms(set, tick, x, y);
  wrap(set, tick, x, y);
  belt(set, tick, x, y);
  stuntPicture(
    set.eye,
    x,
    y - 28 - 349 * leave,
    (201 + 73 * leave) * reveal,
    0.49 * (1 - reveal) + 4 * leave,
  );
}
