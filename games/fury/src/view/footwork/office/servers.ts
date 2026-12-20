import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { officeScraps, type Office } from './desk';

function plugs(set: Office, x: number, y: number, age: number, force: number) {
  for (let i = 0; i < set.leads.length; i++) {
    const cable = set.leads[i];
    if (!cable) continue;
    const side = i - 1;
    const kick = Math.sin(age * 0.15 + i) * force;
    cable.visible = true;
    cable.position.set(x + 80 * side, y);
    cable.rotation = -side * 1.12 + kick * 0.42;
    cable.scale.set(1, 1.25 + 0.43 * kick);
  }
}

function lightning(set: Office, tick: number, x: number, y: number) {
  const on = ease.outQuad((tick - 114) / 21);
  const close = ease.inQuad((tick - 167) / 29);
  for (let i = 0; i < set.bolts.length; i++) {
    const bolt = set.bolts[i];
    if (!bolt) continue;
    bolt.visible = on > 0 && close < 1;
    bolt.position.set(x + (i - 1) * 85, y + 69);
    bolt.rotation = 0.24 * (i - 1);
    bolt.scale.set(0.76, on * (1 - close) * (1.31 + 0.16 * i));
  }
}

function outrage(set: Office, tick: number, x: number, y: number) {
  const storm = ease.linear((tick - 196) / 73);
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const rank = (i % 3) - 1;
    const dx = rank * 88 + side * 171 * storm;
    const dy = i < 3 ? 35 : 91;
    set.crowd[i]?.carry(
      x + dx,
      y + dy + storm * (401 * storm - 442 - i * 22),
      77,
      storm * side * 6,
      20,
      94,
    );
  }
}

/** A full data centre lands first. Then the physical cloud comes down and pulls every plug. */
export function cloudStorage(set: Office, tick: number) {
  const drop = ease.inQuad(tick / 66);
  const rise = ease.outQuad((tick - 66) / 67);
  const impact = Math.sin(Math.PI * ease.linear((tick - 66) / 26));
  const hover = ease.outCubic((tick - 81) / 61);
  const fall = ease.inCubic((tick - 157) / 39);
  const crush = ease.outBack((tick - 196) / 26);
  const exit = ease.inQuad((tick - 255) / 45);
  const x = -138 + 42 * rise + 121 * fall;
  const y =
    48 +
    set.drop * (1 - rise) -
    (453 + set.drop * 2.07) * (1 - drop) +
    64 * crush +
    397 * exit;
  const height = 1 - 0.19 * impact - 0.62 * crush;
  plugs(set, x, y, tick, impact + crush);
  stuntPicture(
    set.rack,
    x,
    y,
    302 * height,
    0.12 * (1 - rise),
    (1 + 0.34 * crush) / height,
  );
  outrage(set, tick, x, y);
  const cx = x + 219 * (1 - fall);
  const cy =
    -85 -
    (1 - hover) * (394 + set.drop) +
    9 * Math.sin(hover * 6) +
    117 * fall +
    318 * exit;
  lightning(set, tick, cx, cy);
  const cloud = 1 - 0.22 * Math.sin(Math.PI * ease.linear((tick - 196) / 27));
  stuntPicture(
    set.cloud,
    cx,
    cy,
    hover > 0 ? (272 + 66 * fall) * cloud : 0,
    -0.16 * (1 - fall),
    1 / cloud,
  );
  officeScraps(set, tick - 196, 34, 41, 0x40dcff);
}

function slipper(
  set: Office,
  side: number,
  angle: number,
  theta: number,
  veil: number,
) {
  const size = 203 - 62 * veil;
  const x =
    set.mum.x +
    100 * set.mum.scale.x * Math.cos(theta) +
    26 * set.mum.scale.y * Math.sin(theta);
  const y =
    set.mum.y +
    100 * set.mum.scale.x * Math.sin(theta) -
    26 * set.mum.scale.y * Math.cos(theta);
  const heelX = (side * 66 * size) / 288;
  const heelY = (58 * size) / 288;
  stuntPicture(
    set.sandal,
    x - heelX * Math.cos(angle) + heelY * Math.sin(angle),
    y - heelY * Math.cos(angle) - heelX * Math.sin(angle),
    size,
    angle,
    side,
  );
}

function rally(set: Office, tick: number, x: number, y: number) {
  const volley = ease.outCubic((tick - 213) / 58);
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const dx = ((i % 3) - 1) * 62 + dir * 98 * volley;
    const dy = i < 3 ? -36 : 51;
    set.crowd[i]?.carry(
      x + dx,
      y + dy - volley * (66 + i * 35),
      64,
      dir * volley * 5,
      19,
      84,
    );
  }
}

/** A server rack rebounds from side to side. The sandal stays gripped by the heel on all three blows. */
export function motherboard(set: Office, tick: number) {
  const enter = ease.outQuad(tick / 34);
  const reverse = ease.inOutQuad((tick - 48) / 44);
  const back = ease.inOutQuad((tick - 127) / 58);
  const flip = 1 - 2 * reverse + 2 * back;
  const first = ease.inCubic((tick - 8) / 26) - ease.outQuad((tick - 34) / 27);
  const second =
    ease.inCubic((tick - 82) / 26) - ease.outQuad((tick - 108) / 31);
  const final = ease.inCubic((tick - 177) / 36);
  const smash = ease.outBack((tick - 213) / 31);
  const leave = ease.inQuad((tick - 267) / 47);
  const contact = first + second + final;
  // Cross behind the heavier rack, turning only while it conceals the change of hand.
  const veil = ease.outQuad((0.57 - Math.abs(flip)) / 0.57);
  const side = flip > 0 ? 1 : -1;
  const x = -151 * flip - set.edge * (1 - enter + leave);
  const y =
    48 +
    set.drop * (1 - 0.63 * back - 0.37 * smash) +
    62 * smash -
    60 * Math.abs(Math.sin((reverse + back) * Math.PI));
  const fold = 1 - 0.21 * (first + second) - 0.69 * smash;
  plugs(set, x, y, tick, contact);
  stuntPicture(
    set.rack,
    x,
    y,
    (231 + 73 * veil) * fold,
    0.31 * (first - second),
    (1 / fold) * (1 + 0.31 * smash),
  );
  rally(set, tick, x, y);
  const mx = 139 * flip + set.edge * (1 - enter + leave);
  const my = y - 58 * (1 - veil) - 54 * smash;
  const lean = 0.27 * flip * (1 - 1.8 * contact);
  stuntPicture(set.mum, mx, my, 264 - 84 * veil, lean, -side);
  slipper(set, side, side * (0.68 - 1.57 * contact + 2.15 * veil), lean, veil);
  const strike = tick >= 213 ? 213 : tick >= 108 ? 108 : 34;
  officeScraps(set, tick - strike, x, y - 84, 0xffba32);
}
