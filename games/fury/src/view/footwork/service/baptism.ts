import { ease } from '../../../../../../packages/core/src/index';
import { commandShow } from '../../../sim/types/command';
import { stuntPicture } from '../scored';
import type { Chapel } from './chapel';

const DUNKS = commandShow('LRLRL.LLR').strikes;
const TIP = Math.hypot(144, 65);

function splash(d: Chapel, t: number, x: number, y: number) {
  const surge = ease.outQuad(t / 15) * (1 - ease.inQuad((t - 19) / 45));
  for (let i = 0; i < d.jets.length; i++) {
    const jet = d.jets[i];
    if (!jet) continue;
    const sign = i === 0 ? -1 : 1;
    jet.visible = t > 0 && surge > 0;
    jet.position.set(x + sign * 16, y);
    jet.scale.set(sign * (1.14 * surge), 1.58 * surge);
    jet.rotation = sign * (ease.linear(t / 64) * 1.38 - 0.82);
  }
}

function scoop(d: Chapel, t: number, i: number, lip: number) {
  const who = d.pews[i];
  const splashAt = DUNKS[who?.strike ?? -1];
  const second = i === 1 || i === 4;
  if (!splashAt || !who) return;
  const age = t - splashAt.tick;
  const target = d.seatAim(i);
  const hand = second ? 1 : -1;
  const origin = d.font.x + hand * 31;
  const end = target?.x ?? d.font.x + hand * 91;
  const height = target?.y ?? d.floor - 9;
  const dunk = ease.inOutQuad(age / 19);
  const reach = ease.outQuad((age + 18) / 18) * (1 - dunk);
  const x = origin + (end - origin) * reach;
  const y = lip + (height - lip) * reach - 353 * dunk * (1 - dunk);
  if (age > -18 && age < 19) reachWithWater(d, second, origin, lip, x, y);
  const up = ease.linear((t - 204 - i * 2) / 63);
  const spread = i - 2;
  const fly = ease.outQuad(up);
  const leap = 4 * up * (1 - up);
  const tall =
    79 * (1 - dunk) +
    84 * ease.outQuad(up * 7) * (1 - ease.inQuad((up - 0.6) / 0.4));
  who.carry(
    x + spread * 96 * fly,
    y - (155 + d.drop * 0.3 + 14 * i) * leap + 123 * up * up,
    tall,
    hand * (1.4 * dunk + 7 * up),
    2,
    0,
    1,
    0,
  );
}

function reachWithWater(
  d: Chapel,
  second: boolean,
  origin: number,
  lip: number,
  x: number,
  y: number,
) {
  const stream = d.water[second ? 1 : 0];
  if (!stream) return;
  const sign = x < origin ? -1 : 1;
  const size = Math.hypot(x - origin, y - lip) / TIP;
  stream.visible = true;
  stream.position.set(origin, lip);
  stream.rotation =
    Math.atan2(y - lip, x - origin) - Math.atan2(-65, sign * 144);
  stream.scale.set(sign * size, size);
}

function cannonball(d: Chapel, t: number, lip: number) {
  const mark = d.aim(2);
  const charge = ease.inQuad((t - 143) / 41);
  const tug = ease.inOutQuad((t - 184) / 17);
  const press = ease.outQuad((t - 184) / 4) - ease.outQuad((t - 188) / 11);
  const x = mark?.x ?? d.font.x;
  const y = mark?.y ?? d.floor - 45;
  const flight = 1 - charge;
  const start = ease.outCubic((t - 114) / 29);
  const height =
    168 * start * (1 - 0.43 * press) * (1 - ease.inQuad((t - 201) / 13));
  stuntPicture(
    d.brick,
    x + (d.font.x - x) * (tug + flight) - (325 + 227 * (1 - start)) * flight,
    y + (lip - y) * (tug + flight) - 171 * flight - 310 * tug * (1 - tug),
    height,
    -0.39 + 1.06 * charge + 2.4 * tug,
    1 + 0.47 * press,
  );
}

function bowlX(d: Chapel, t: number, hop: number) {
  const enter = ease.outQuad((t - 7) / 40);
  const slide = ease.inOutQuad((t - 146) / 38);
  const left = d.aim(0)?.x ?? -162;
  const right = d.aim(1)?.x ?? 142;
  const end = d.aim(2)?.x ?? 173;
  return (
    left -
    d.edge * (1 - enter) +
    (right - left) * hop +
    (end - right) * slide +
    d.edge * ease.inQuad((t - 243) / 41)
  );
}

/** Two sweeps of the bowl, then a cannonball drives the whole congregation out in a geyser. */
export function baptism(d: Chapel, t: number) {
  const hop = ease.inOutQuad((t - 82) / 38);
  const x = bowlX(d, t, hop);
  const age = t - (t < 82 ? 47 : t < 146 ? 120 : 184);
  const jolt = ease.outQuad(age / 5) - ease.outBack((age - 5) / 21);
  const heave = ease.outQuad((age - 15) / 6) - ease.outBack((age - 21) / 18);
  const scale = (178 - 34 * jolt - 24 * heave) / 288;
  const y = d.floor - 124 * scale - 635 * hop * (1 - hop);
  const lip = y - 95 * scale;
  stuntPicture(d.font, x, y, scale * 288, 0, 1.09 + 0.26 * jolt + 0.2 * heave);
  d.rim.position.copyFrom(d.font.position);
  d.rim.scale.copyFrom(d.font.scale);
  d.rim.visible = age > 12 && age < 32;
  for (let i = 0; i < d.water.length; i++) {
    const jet = d.water[i];
    if (jet) jet.visible = false;
  }
  for (let i = 0; i < d.pews.length; i++) scoop(d, t, i, lip);
  cannonball(d, t, lip);
  splash(d, t - 200, x, lip);
}
