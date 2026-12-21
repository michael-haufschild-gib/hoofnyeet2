import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { officeScraps, pinOfficeProp, type Office } from './desk';

const CUTS = [35, 92, 92, 186, 186] as const;

function dismissal(set: Office, tick: number) {
  const display = ease.outBack((tick - 186) / 39);
  const exit = ease.inQuad((tick - 244) / 42);
  for (let i = 0; i < CUTS.length; i++) {
    const at = CUTS[i],
      paper = set.slips[i],
      who = set.crowd[i];
    if (at === undefined || !paper || !who) continue;
    paper.visible = false;
    if (!who.occupied) continue;
    const issue = ease.linear((tick - at) / 30);
    const dx = i - 2;
    const size = 108 + 43 * display;
    const x = dx * (86 + 19 * display) - 19 - exit * (set.edge + 65 * dx);
    const y = set.sky - 31 + 14 * dx * dx + 11 * display - 131 * exit;
    const angle = dx * 0.24 - 0.32 * exit;
    // The same arc carries the severance notice and the employee stapled to its seal.
    who.carry(x, y, size * 0.64, angle, 30, 52, 1, 0);
    const stamp = size * ease.outBack(issue * 1.45);
    const twist = angle * issue;
    pinOfficeProp(
      paper,
      who.x + (x - who.x) * issue,
      who.y + (y - who.y) * issue - 208 * issue * (1 - issue),
      21,
      69,
      stamp,
      twist,
    );
  }
}

function cutter(set: Office, tick: number, strike: number, age: number) {
  const target = set.aim(strike);
  const attack = ease.inOutQuad((age + 26) / 26) - ease.outQuad(age / 25);
  const enter = ease.outCubic(tick / 30);
  const retreat = ease.inQuad((tick - 236) / 51);
  const kick = Math.sin(Math.PI * ease.linear(age / 24));
  const lean = 0.26 * attack - 0.32 * kick - 0.24 * retreat;
  const wheel = -248 - (1 - enter + retreat) * set.edge + 12 * attack;
  pinOfficeProp(set.worker, wheel, set.floor, -43, 135, 228, lean);
  const latchX = set.worker.x + 79 * Math.cos(lean) + 23 * Math.sin(lean);
  const latchY = set.worker.y + 79 * Math.sin(lean) - 23 * Math.cos(lean);
  const tx = target?.x ?? -155;
  const ty = target?.y ?? set.floor - 55;
  const size = 166 + 24 * ease.linear((tick - 35) / 151);
  const radius = (132 / 288) * size;
  const reach = Math.max(-0.89, Math.min(0.89, (-229 - tx) / radius));
  const teethX = tx + radius * reach;
  const teethY = ty - radius * Math.sqrt(1 - reach * reach);
  const x = latchX + 30 + (teethX - latchX - 30) * attack;
  const y = latchY - 109 + (teethY - latchY + 109) * attack;
  const dx = x - latchX,
    dy = y - latchY;
  set.arm.visible = true;
  set.arm.position.set(latchX, latchY);
  set.arm.rotation = Math.atan2(dy, dx);
  set.arm.scale.x = Math.sqrt(dx * dx + dy * dy) / 100;
  stuntPicture(set.blade, x, y, size, tick * -0.107 - attack);
}

/** Roll up on one wheel, cut toward each employee and fan out signed pink slips. */
export function jobVacancy(set: Office, tick: number) {
  const strike = tick < 63 ? 0 : tick < 137 ? 1 : 2;
  const at = strike === 0 ? 35 : strike === 1 ? 92 : 186;
  cutter(set, tick, strike, tick - at);
  dismissal(set, tick);
  const cut = tick >= 186 ? 3 : tick >= 92 ? 1 : 0;
  officeScraps(set, tick - CUTS[cut], cut, 0xff79a3);
}

function wrap(set: Office, age: number, x: number, y: number, exit: number) {
  const spread = ease.linear((set.floor - y - 186) / 74);
  for (let i = 0; i < set.bands.length; i++) {
    const band = set.bands[i];
    if (!band) continue;
    const wind = ease.inOutQuad((age - i * 20) / 23);
    const dir = i % 2 === 0 ? 1 : -1;
    const size = 1.11 - Math.abs(i - 3) * 0.13;
    const centre = dir * (1 - wind) * 105 * size;
    band.visible = wind > 0;
    band.position.set(
      x + centre * spread + exit * dir * 305,
      y + (86 - i * 29) * spread - 311 * exit,
    );
    band.rotation = dir * (0.1 + 0.38 * (1 - wind) + exit);
    band.scale.set(size * wind, 0.93);
  }
}

function stamp(set: Office, tick: number) {
  const strike = tick < 82 ? 0 : tick < 150 ? 1 : 2;
  const at = strike === 0 ? 54 : strike === 1 ? 110 : 195;
  const target = set.aim(strike);
  const cross = ease.inOutQuad((tick - 65) / 34);
  const lunge =
    ease.inOutQuad((tick - at + 27) / 27) - ease.outQuad((tick - at) / 28);
  const returnTrip = ease.linear((tick - 137) / 39);
  const exit = ease.inQuad((tick - 236) / 60);
  const side = 2 * cross - 1;
  const tx = target?.x ?? 143 * side;
  const ty = target?.y ?? set.floor - 59;
  const x = side * 182 - set.edge * (1 - ease.outQuad(tick / 39) - exit);
  const y = set.sky + 30 + 94 * Math.sin(returnTrip * Math.PI);
  const angle = 0.62 * side + 2 * Math.PI * returnTrip;
  pinOfficeProp(
    set.roll,
    x + (tx - x) * lunge,
    y + (ty - y) * lunge,
    -3,
    80,
    173,
    angle,
  );
}

function terms(set: Office, x: number, y: number, reveal: number) {
  for (let i = 0; i < 5; i++) {
    const side = i < 2 ? -1 : 1;
    set.crowd[i]?.carry(
      x + side * (108 + 16 * reveal),
      y + (i < 2 ? i * 119 - 56 : (i - 3) * 76),
      99,
      side * (0.46 + reveal * 0.46),
      28,
      77,
      1,
      0,
    );
  }
}

/** Stamp the targets with the seal, reel them into a bundle and let one eye read the small print. */
export function termsAndConditions(set: Office, tick: number) {
  stamp(set, tick);
  let first = 0;
  while (first < 5 && !set.crowd[first]?.occupied) first++;
  const who = set.crowd[first];
  if (!who?.occupied) {
    set.feed.visible = false;
    set.eye.visible = false;
    for (const band of set.bands) band.visible = false;
    return;
  }
  const start = who.strike === 0 ? 54 : who.strike === 1 ? 110 : 195;
  const lift = ease.outCubic((tick - start) / 45);
  const reveal = ease.outBack((tick - 195) / 37);
  const leave = ease.inQuad((tick - 249) / 50);
  const x = who.x - (6 + who.x) * lift * lift;
  const y = who.y + (set.sky - who.y) * lift - 349 * leave;
  const dx = set.roll.x - x,
    dy = set.roll.y - y;
  set.feed.visible = true;
  set.feed.position.set(x + dx * 0.5, y + dy * 0.5);
  set.feed.scale.set(Math.sqrt(dx * dx + dy * dy) / 224, 0.78);
  set.feed.rotation = Math.atan2(dy, dx);
  const age = (tick - start) * (141 / Math.max(30, 195 - start));
  terms(set, x, y, reveal);
  wrap(set, age, x, y, leave);
  stuntPicture(
    set.eye,
    x,
    y - 13,
    (185 + 73 * leave) * reveal,
    0.49 * (1 - reveal) + 4 * leave,
  );
}
