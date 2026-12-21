import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { linkUtensil } from './cutlery';
import type { Kitchen } from './kitchen';

function grind(set: Kitchen, tick: number) {
  const roll = ease.outCubic(tick / 20);
  const leave = ease.inQuad((tick - 137) / 27);
  const x = -set.edge + (set.edge - 195) * (roll - leave);
  const chew =
    Math.sin(Math.PI * ease.linear((tick - 45) / 24)) +
    Math.sin(Math.PI * ease.linear((tick - 117) / 23));
  const h = 206 - 21 * chew;
  const y = set.floor - h * 0.46;
  stuntPicture(set.mincer, x, y, h, 0, 206 / h);
  set.shadow(0, x, 76);
}

// A travelling bell scoops one end of the crowd at a time. The elbow stays above the kick line.
function scoop(set: Kitchen, tick: number) {
  const second = tick >= 61;
  const i = second ? 1 : 0;
  const age = tick - (second ? 95 : 22);
  const to = set.aim(i);
  const opening = set.mincer.x;
  const rim = set.mincer.y - set.mincer.height * 0.39;
  const reach = ease.outQuad(1 + age / (second ? 34 : 22));
  const pull = ease.inOutQuad((age - 6) / 31);
  const returnTrip = ease.inOutQuad((age - 15) / 20);
  const close = ease.linear(age / 6) * (1 - pull);
  const x =
    opening +
    ((to?.x ?? (second ? 177 : -115)) - opening) * reach * (1 - returnTrip);
  const scoopY = to?.y ?? set.floor - 51;
  const press = close * (set.floor - scoopY - 20);
  const deep = ease.inCubic(1 + age / 20);
  const arc = Math.sin(Math.PI * pull);
  const y =
    rim +
    (scoopY - rim) * deep * (1 - pull) +
    press -
    138 * arc -
    90 * Math.sin(Math.PI * reach);
  const elbow = Math.min(set.high - 12, y - 55);
  linkUtensil(set.rails[0], opening, rim, opening, elbow);
  linkUtensil(set.rails[1], opening, elbow, x, elbow);
  linkUtensil(set.rails[2], x, elbow, x, y - 47);
  set.intake.visible = true;
  set.intake.position.set(x, y);
  set.intake.scale.set(1 + close * 0.16, 1 - close * 0.13);
  const shrink = ease.inQuad((age - 20) / 15);
  const width = 1 + close * 0.8 - 0.55 * arc;
  const tall = to?.tall ?? 65;
  const h = (tall + (Math.min(31, tall * 0.38) - tall) * close) * (1 - shrink);
  set.diners[i].carry(
    x,
    y + (20 - h * 0.5) * close - 45 * shrink,
    h,
    -0.3 * arc,
    1,
    0,
    width,
    0,
  );
}

function sweetheart(set: Kitchen, tick: number, x: number, y: number) {
  const k = ease.outBack((tick - 176) / 20);
  const romance = k > 0 && set.held(0) && set.held(1);
  set.heart.visible = romance;
  set.heart.scale.set(0.86 * k);
  set.heart.position.set(x + 43, y - 21 - 68 * k);
  set.heart.rotation = 0.21;
  set.kiss.visible = romance;
  set.kiss.position.set(x, y);
  set.kiss.scale.set(0.64 * k);
}

function stuffed(set: Kitchen, tick: number, i: 0 | 1, spring: number) {
  const since = tick - (i === 0 ? 66 : 138);
  const who = set.diners[i];
  if (since < 0) {
    if (since >= -8) who.carry(0, 0, 0, 0);
    return;
  }
  const side = i === 0 ? -1 : 1;
  const emerge = ease.outBack(since / 15);
  const { x, y, height, rotation } = set.sausage;
  const spacing = side * height * (0.195 - 0.079 * spring);
  who.carry(
    x + spacing * Math.cos(rotation - 0.32),
    y + spacing * Math.sin(rotation - 0.32),
    height * 0.24 * emerge,
    side * 0.32,
    1,
    0,
    1,
    0,
  );
}

// Tie the victim to the painted end knot, even when the casing turns end over end.
function casing(set: Kitchen, tick: number) {
  const fill = ease.outCubic((tick - 61) / 38);
  const full = ease.outCubic((tick - 133) / 22);
  const wind = ease.inOutQuad((tick - 136) / 23);
  const slam = ease.inQuad((tick - 146) / 24);
  const press = ease.outQuad((tick - 170) / 7);
  const spring = ease.outCubic((tick - 177) / 30);
  const toss = ease.inQuad((tick - 225) / 44);
  const squash = press * (1 - spring);
  const size = 154 * fill + 116 * full - 56 * squash;
  const to = set.aim(2);
  const impact = to?.x ?? -182;
  const down = to?.y ?? set.floor - 49;
  const x = impact + (-185 - impact) * press;
  const y = down + (set.floor - down - 17) * press;
  const lean = Math.max(-0.55, Math.min(0.55, (impact + 190) / 122));
  const turn =
    0.32 +
    (0.5 * Math.PI + 0.065 - lean) * wind +
    lean * press +
    0.28 * spring +
    5 * toss;
  const along = 0.42 * size;
  const across = -0.17 * size;
  const knotX = along * Math.cos(turn) - across * Math.sin(turn);
  const knotY = along * Math.sin(turn) + across * Math.cos(turn);
  const launch = -125 + 66 * fill - 69 * wind;
  const above = set.floor - 78 - 169 * fill - 26 * wind;
  const cx =
    launch + (x - knotX - launch) * slam + 9 * spring - set.edge * toss;
  const cy = above + (y - knotY - above) * slam - 39 * spring - 226 * toss;
  stuntPicture(set.sausage, cx, cy, size, turn);
  set.shadow(1, cx, (23 + 45 * squash) * fill);
  stuffed(set, tick, 0, spring);
  stuffed(set, tick, 1, spring);
  const launchAway = ease.inQuad((tick - 178) / 42);
  const height = (to?.tall ?? 66) * (1 - press) + press * (25 + 61 * spring);
  set.diners[2].carry(
    x - 360 * launchAway,
    y - 220 * launchAway - 60 * spring,
    height,
    -5 * launchAway,
    1,
    0,
    1 + 3.6 * squash,
    0,
  );
  sweetheart(set, tick, cx, cy);
}

/** Two customers take the same chute and wind up tied together, hammering the third into the boards. */
export function meatCute(set: Kitchen, tick: number) {
  grind(set, tick);
  scoop(set, tick);
  casing(set, tick);
}

function shell(set: Kitchen, tick: number, i: 0 | 1) {
  const split = ease.outCubic(tick / 25);
  const fall = ease.inQuad((tick - 15) / 40);
  const who = set.diners[i];
  const size = who.marked ? Math.max(98, who.tall * 1.1) : 108;
  const x = who.marked ? who.x : (2 * i - 1) * 156;
  const y = who.marked ? who.y : set.floor - 49;
  const side = x < 0 ? -1 : 1;
  const turn = side * (split * 2 + fall * 4);
  const h = size * (1 - fall);
  const top = set.shells[2 * i],
    bottom = set.shells[2 * i + 1];
  if (top)
    stuntPicture(
      top,
      x + 58 * side * split,
      y - 0.18 * size - 130 * split + 196 * fall,
      h,
      Math.PI - turn,
    );
  if (bottom)
    stuntPicture(
      bottom,
      x + 118 * side * split,
      y + 0.18 * size - 31 * split + 196 * fall,
      h,
      turn,
    );
}

function sunnySide(set: Kitchen, tick: number, x: number, y: number) {
  const flip = ease.inOutQuad((tick - 68) / 66);
  const flight = Math.sin(Math.PI * flip);
  const hop = Math.sin(Math.PI * ease.linear((tick - 155) / 51));
  const cook = ease.outBack((tick - 14) / 25);
  for (let i = 0; i < 2; i++) {
    const egg = set.sunny[i],
      who = set.diners[i];
    if (!egg || !who) continue;
    const side = i === 0 ? -1 : 1;
    const dx = side * (50 + 74 * flight + 16 * hop);
    const tx = x + dx;
    const ty = y - 15 - 27 * flight - 40 * hop;
    const turn = side * (0.21 + 2 * Math.PI * flip);
    const rise = ease.outCubic(tick / 41);
    const sx = who.marked ? who.x : side * 156;
    const sy = who.marked ? who.y : set.floor - 49;
    const ex = sx + (tx - sx) * ease.inOutQuad((tick - 7) / 34);
    const ey = sy + (ty - sy) * rise;
    stuntPicture(egg, ex, ey, 106 * cook, turn);
    who.carry(
      ex,
      ey - 5 * cook,
      who.tall * (1 - rise) + 48 * rise,
      turn,
      1,
      0,
      1 + 0.44 * Math.sin(Math.PI * rise),
      0,
    );
  }
}

function chin(
  set: Kitchen,
  tick: number,
  x: number,
  y: number,
  radius: number,
) {
  const drop = ease.outQuad((tick - 177) / 8);
  const lift = ease.outCubic((tick - 185) / 23);
  const fling = ease.inQuad((tick - 215) / 38);
  const star = set.diners[2];
  const pinch = drop * (1 - lift);
  const height = star.tall * (1 - drop) + 20 * drop + 38 * lift;
  const tx = star.x + (x - star.x) * drop + 374 * fling;
  const ty =
    star.y + (y + radius - star.y) * drop - 0.46 * radius * lift - 215 * fling;
  star.carry(tx, ty, height, fling * 7, 1, 0, 1 + 3.7 * pinch, 0);
  set.kiss.visible = lift > 0 && set.held(0) && !star.occupied;
  set.kiss.position.set(x, y + radius * 0.49);
  set.kiss.scale.set(0.9 * lift);
}

/** Two shells burst around the opening pair. The pan flips, swings down rim first and pries the last guest off the floor. */
export function eggsecution(set: Kitchen, tick: number) {
  const catchUp = ease.outCubic(tick / 45);
  const flip = ease.inOutQuad((tick - 68) / 66);
  const swing = ease.inOutQuad((tick - 131) / 33);
  const slam = ease.inCubic((tick - 146) / 31);
  const press = ease.outQuad((tick - 177) / 8);
  const lift = ease.outBack((tick - 185) / 33);
  const exit = ease.inQuad((tick - 235) / 44);
  const h = 271 + 30 * catchUp - 40 * slam + 36 * lift;
  const radius = 0.335 * h;
  const to = set.aim(1);
  const tx = to?.x ?? 179;
  const ty = to?.y ?? set.floor - 48;
  const dx = Math.min(0.87 * radius, Math.max(-0.87 * radius, 185 - tx));
  const dy = Math.sqrt(radius * radius - dx * dx);
  const high = set.high - 17;
  const x =
    -set.edge * (1 - catchUp) +
    182 * swing +
    (tx + dx - 182) * slam * (1 - press) +
    set.edge * exit;
  const y =
    high +
    (ty - dy - high) * slam * (1 - press) +
    (set.floor - 11 - radius - high) * press -
    72 * lift -
    147 * exit;
  const angle =
    -0.4 -
    0.58 * Math.sin(Math.PI * flip) -
    0.82 * swing -
    0.4 * lift +
    1.15 * exit;
  stuntPicture(
    set.skillet,
    x + 0.14 * h * Math.cos(angle),
    y + 0.14 * h * Math.sin(angle),
    h,
    angle,
  );
  set.shadow(0, x, 36 * catchUp + 39 * slam - 23 * lift);
  shell(set, tick, 0);
  shell(set, tick, 1);
  sunnySide(set, tick, x, y);
  chin(set, tick, x, y, radius);
}
