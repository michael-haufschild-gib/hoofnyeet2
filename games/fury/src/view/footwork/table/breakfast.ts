import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Kitchen } from './kitchen';

function intoTheHopper(set: Kitchen, tick: number, x: number, y: number) {
  for (let i = 0; i < 2; i++) {
    const who = set.diners[i];
    const age = tick - (i === 0 ? 22 : 95);
    if (!who || age >= 47) continue;
    const swallow = ease.inQuad((age - 26) / 19);
    who.carry(
      x,
      y - 127 + 40 * swallow,
      78 * (1 - swallow),
      i === 0 ? -0.2 : 0.24,
      26,
      86,
      0.92,
    );
  }
}

function sweetheart(
  set: Kitchen,
  k: number,
  x: number,
  y: number,
  bend: number,
) {
  set.heart.visible = k > 0;
  set.heart.scale.set(1.15 * ease.outBack(k));
  set.heart.position.set(x - 86 * bend, y - 62 - 24 * ease.outQuad(k));
  set.heart.rotation = bend - 0.2 * (1 - k);
  set.kiss.visible = k > 0;
  set.kiss.position.set(x, y + 13);
  set.kiss.scale.set(0.6 * k);
}

function courtship(set: Kitchen, tick: number, nozzle: number, y: number) {
  const feed = ease.outQuad((tick - 62) / 40);
  const stuff = ease.inOutQuad((tick - 124) / 34);
  const pounce = ease.outBack((tick - 146) / 29);
  const depart = ease.inQuad((tick - 235) / 39);
  const slam = ease.outCubic((tick - 170) / 32);
  const size = 168 * feed + 126 * stuff + 172 * slam;
  const x =
    nozzle + 78 * feed + 58 * stuff - 143 * pounce + 112 * slam + 480 * depart;
  const rise =
    y -
    61 * stuff +
    83 * pounce -
    91 * slam -
    247 * depart +
    set.drop * pounce * (1 - slam);
  const bend = -0.33 * pounce + 0.41 * slam - 0.67 * depart;
  stuntPicture(set.sausage, x, rise, size, 0.31 + bend);
  for (let i = 0; i < 2; i++) {
    const since = tick - (i === 0 ? 69 : 142);
    const who = set.diners[i];
    const eye = set.eyes[i];
    if (!who || !eye || since < 0) continue;
    const emerge = ease.outBack(since / 21);
    const side = i === 0 ? -1 : 1;
    const separation = side * size * (0.19 - 0.066 * slam);
    eye.visible = emerge > 0 && !who.occupied;
    eye.rotation = side * 0.13 + bend;
    eye.position.set(x + separation, rise + bend * separation - size * 0.075);
    eye.scale.set(-side * size * 0.00165 * emerge, size * 0.0016 * emerge);
    who.carry(
      x + separation,
      rise + bend * separation + 10,
      size * 0.222 * emerge,
      bend - side * 0.2 * slam,
    );
  }
  const launch = ease.inQuad((tick - 186) / 57);
  set.diners[2].carry(
    x - 0.37 * size - 288 * launch,
    rise + 32 - 53 * launch,
    81,
    -6 * launch,
    19,
    69,
  );
  sweetheart(set, ease.linear((tick - 163) / 39), x, rise, bend);
}

/** Two customers vanish through the hopper and emerge cheek to cheek in one skin. */
export function meatCute(set: Kitchen, tick: number) {
  const grind = ease.outBack(tick / 34);
  const recoil = ease.inCubic((tick - 135) / 42);
  const tremble = Math.sin(tick * 0.66) * grind;
  const crush =
    1 -
    0.09 * Math.sin(Math.PI * ease.linear((tick - 43) / 28)) -
    0.13 * Math.sin(Math.PI * ease.linear((tick - 115) / 29));
  const x = -set.edge + (set.edge - 157) * grind - (set.edge - 157) * recoil;
  const y =
    11 +
    48 * (1 - grind) +
    3 * tremble +
    set.drop * 0.47 * (1 - ease.outQuad((tick - 21) / 37));
  stuntPicture(
    set.mincer,
    x,
    y,
    238 * crush,
    tremble * 0.02 - 0.18 * (1 - grind) - recoil,
    1 / crush,
  );
  intoTheHopper(set, tick, x, y);
  courtship(set, tick, -79, 30);
}

function shellPart(
  set: Kitchen,
  i: number,
  x: number,
  y: number,
  crack: number,
) {
  const shard = set.shells[i];
  if (!shard) return;
  const side = i < 2 ? -1 : 1;
  const bottom = i % 2 === 1;
  const direction = bottom ? 1 : -1;
  const thrust = bottom ? 267 : 186;
  stuntPicture(
    shard,
    x + side * (64 + thrust * crack),
    y +
      direction * (21 + 43 * crack) +
      crack * (478 * crack - (bottom ? 242 : 606)),
    crack === 1 ? 0 : 117 - 40 * crack,
    (bottom ? 0 : Math.PI) + side * direction * crack * 6,
  );
}

function shellFragments(set: Kitchen, tick: number, x: number, y: number) {
  const crack = ease.linear((tick - 36) / 61);
  for (let i = 0; i < set.shells.length; i++) shellPart(set, i, x, y, crack);
}

function sunnySide(
  set: Kitchen,
  tick: number,
  x: number,
  y: number,
  tilt: number,
) {
  const fry = ease.outBack((tick - 36) / 28);
  const flip = ease.linear((tick - 92) / 85);
  const flight = 4 * flip * (1 - flip);
  for (let i = 0; i < 2; i++) {
    const egg = set.sunny[i],
      who = set.diners[i];
    if (!egg || !who) continue;
    const side = i === 0 ? -1 : 1;
    const dx = side * (66 + 38 * flight);
    const ey = y + tilt * dx - (i === 0 ? 143 : 109) * flight;
    const ex = x + dx;
    stuntPicture(egg, ex, ey, 151 * fry, tilt + side * flip * 2 * Math.PI);
    who.carry(
      ex,
      ey - 13 * fry,
      71 - 16 * fry,
      tilt + side * flip * 2 * Math.PI,
      25,
      104,
    );
  }
}

/** Crack two shells, flip the guilty pair, then land a judicial blow with the handle. */
export function eggsecution(set: Kitchen, tick: number) {
  const catchUp = ease.outQuad(tick / 34);
  const toss = ease.linear((tick - 92) / 85);
  const sweep = ease.inQuad((tick - 135) / 42);
  const slap = ease.outBack((tick - 177) / 30);
  const exit = ease.inQuad((tick - 236) / 45);
  const tilt = 0.24 * sweep - 0.31 * slap;
  const angle = tilt + 2 * Math.PI * toss;
  const pan = 439 + 43 * slap;
  const x = -31 + 32 * sweep - 27 * slap - set.edge * exit;
  const y =
    182 -
    189 * catchUp +
    set.drop * (1 - catchUp) +
    32 * Math.sin(Math.PI * toss) +
    set.drop * sweep * (1 - slap) -
    26 * slap -
    165 * exit;
  stuntPicture(
    set.skillet,
    x + 0.14 * pan * Math.cos(angle),
    y + 0.14 * pan * Math.sin(angle),
    pan,
    angle,
  );
  shellFragments(set, tick, x, y);
  sunnySide(set, tick, x, y, tilt);
  const fling = ease.inQuad((tick - 192) / 52);
  set.diners[2].carry(
    x + 225 + 255 * fling,
    y + 34 - 99 * fling,
    86,
    1 + 7 * fling,
    14,
    36,
    0.76,
  );
  set.kiss.visible = slap > 0;
  set.kiss.position.set(x, y + 64);
  set.kiss.scale.set(1, 1.13 * slap);
}
