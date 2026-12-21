import { ease } from '../../../../../../packages/core/src/index';
import type { Graphics } from 'pixi.js';
import { stuntPicture } from '../scored';
import { linkUtensil } from './cutlery';
import type { Kitchen } from './kitchen';

function hinge(part: Graphics, x: number, y: number, toX: number, toY: number) {
  const dx = toX - x;
  const dy = toY - y;
  part.position.set(x, y);
  part.rotation = Math.atan2(dy, dx);
  part.scale.set(Math.sqrt(dx * dx + dy * dy) / 100, 1);
}

function squeeze(set: Kitchen, tick: number) {
  const aim = set.aim(0);
  const drop = ease.inCubic((tick - 52) / 38);
  const flatten = ease.outQuad((tick - 90) / 6);
  const roll = ease.linear((tick - 96) / 46);
  const bounce = 4 * roll * (1 - roll);
  const press = ease.inCubic((tick - 166) / 33);
  const pop = ease.outCubic((tick - 213) / 24);
  const squash = flatten * (1 - ease.outCubic(roll * 3));
  const firstX = aim?.x ?? 162;
  const firstY = aim?.y ?? set.floor - 41;
  const h = 97 - 58 * squash - 73 * press;
  const start = set.duck.x - 55;
  const tx = start + (firstX - start) * drop;
  const ty = set.duck.y + 17 + (firstY - set.duck.y - 17) * drop;
  const ground = ty + (set.floor - 19 - firstY) * flatten;
  const x = tx + (set.press.x - tx) * roll;
  const y = ground + (set.press.y - 9 - h * 0.5 - ground) * roll - 85 * bounce;
  const wide = 1 + 0.22 * press + 0.19 * squash;
  stuntPicture(set.orange, x, y, h, 2 * Math.PI * roll, (97 * wide) / h);
  set.diners[0].carry(x, y, h * 0.65, roll * 2 * Math.PI, 6, 0, 97 / h, 0);
  set.upper.visible = true;
  set.upper.position.set(
    set.press.x,
    set.press.y - 33 - 100 * (1 - press) - 86 * pop,
  );
  set.lever.visible = true;
  hinge(
    set.lever,
    set.upper.x + 20,
    set.upper.y - 9,
    set.duck.x - 0.32 * set.duck.height,
    set.duck.y + 0.14 * set.duck.height,
  );
}

function serve(set: Kitchen, tick: number) {
  const cup = ease.outCubic((tick - 108) / 56);
  const eye = ease.outQuad((tick - 216) / 30);
  const fill = ease.outQuad((tick - 207) / 33);
  const exit = ease.inQuad((tick - 267) / 34);
  const x = -set.edge + (set.edge - 177) * cup - set.edge * exit;
  const scale = 0.97 + 0.12 * eye;
  const y = set.floor - 11 * scale;
  set.glass.visible = set.juice.visible = true;
  set.glass.position.set(x, y);
  set.glass.scale.set(scale);
  set.juice.position.set(x, y);
  set.juice.scale.set(scale, scale * fill);
  set.shadow(0, x, 55 * scale);
  const spread = ease.outBack((tick - 217) / 24);
  set.umbrella.visible = spread > 0;
  set.umbrella.position.set(x - 31 * scale, y - 154 * scale);
  set.umbrella.scale.set(0.93 * spread * scale);
  set.umbrella.rotation = -0.43;
  const reach =
    ease.outQuad((tick - 214) / 32) * (1 - ease.inQuad((tick - 264) / 17));
  const sx = x + 33 * scale;
  const sy = y - 166 * scale;
  set.straw.visible = reach > 0;
  hinge(
    set.straw,
    sx,
    sy,
    sx + (set.duck.x - 0.235 * set.duck.height - sx) * reach,
    sy + (set.duck.y + 0.055 * set.duck.height - sy) * reach,
  );
}

function pour(set: Kitchen, tick: number) {
  const x = set.press.x - 103;
  const y = set.press.y + 23;
  const dx = x - set.glass.x;
  const dy = y - set.glass.y + 128;
  const flow = ease.outCubic((tick - 199) / 11);
  const dry = ease.inQuad((tick - 221) / 23);
  const height = flow * (1 - dry);
  for (let i = 0; i < set.jets.length; i++) {
    const jet = set.jets[i];
    if (!jet) continue;
    jet.visible = height > 0 && (i === 0 || set.held(1));
    jet.position.set(x, y);
    jet.scale.set(
      (-flow * Math.sqrt(dx * dx + dy * dy)) / 184,
      (2.57 + i * 0.65) * height,
    );
    jet.rotation = Math.atan2(dy, dx) - 0.14;
    jet.alpha = 1 - dry;
  }
}

// Lift each flattened guest clear of the kicking lane before pouring them into their own row of the glass.
function garnish(set: Kitchen, tick: number, i: number, x: number, y: number) {
  const who = set.diners[i + 1];
  if (!who) return;
  const scale = set.glass.scale.y;
  const tx = set.glass.x + (i === 0 ? 0 : i === 1 ? -24 : 24) * scale;
  const ty = set.glass.y - (i === 0 ? 37 : 88) * scale;
  const launch = ease.linear((tick - 207) / (37 + i * 3));
  const cross = ease.inOutQuad((launch - 0.16) / 0.69);
  const arc = 4 * launch * (1 - launch);
  const press = ease.outQuad((tick - 199) / 7);
  const toss = ease.outQuad(launch * 3);
  const wide = 1 + 3.1 * press * (1 - toss);
  const h = who.tall * (1 - press) + press * (19 + toss * 29);
  who.carry(
    x + (tx - x) * cross,
    y + (ty - y) * launch - arc * (182 + i * 18),
    h,
    launch * Math.PI * 2,
    1,
    0,
    wide,
    0,
  );
}

function piston(
  set: Kitchen,
  tick: number,
  i: number,
  bar: number,
  reach: number,
  mast: number,
  spread: number,
) {
  const who = set.diners[i + 1],
    ram = set.rams[i];
  if (!who || !ram) return;
  const to = i === 0 ? set.aim(1) : who.marked ? who : undefined;
  ram.visible = to !== undefined && reach > 0;
  const x = to?.x ?? 0;
  const y = to?.y ?? bar;
  const press = ease.outQuad((tick - 199) / 7);
  const sy = y + (set.floor - 19 - y) * press;
  const size = Math.max(0.45, Math.min(0.83, (to?.tall ?? 0) / 151));
  const axis = mast + (x - mast) * spread;
  ram.position.set(axis, bar - 41 + (sy - bar + 41) * reach);
  ram.scale.set(size * reach, 0.63 * reach);
  linkUtensil(set.rails[i], axis, bar, axis, ram.visible ? ram.y : bar, 0.66);
  garnish(set, tick, i, x, sy);
}

function pistons(set: Kitchen, tick: number) {
  const lift = ease.outQuad((tick - 207) / 21);
  const reach = ease.inCubic((tick - 165) / 34) * (1 - lift);
  const mast = set.press.x + 71;
  const pivot = set.press.y - 149;
  const raise = ease.outCubic((tick - 159) / 6) - ease.inQuad((tick - 228) / 8);
  const bar = pivot + (set.high - 8 - pivot) * raise;
  const spread =
    ease.outQuad((tick - 165) / 17) - ease.inQuad((tick - 219) / 9);
  linkUtensil(set.rails[4], mast, pivot, mast, bar, 1.2);
  let left = mast,
    right = mast;
  for (let i = 0; i < 3; i++) {
    piston(set, tick, i, bar, reach, mast, spread);
    const ram = set.rams[i];
    if (!ram?.visible) continue;
    left = Math.min(left, ram.x);
    right = Math.max(right, ram.x);
  }
  linkUtensil(set.rails[3], left, bar, right, bar, 0.72);
}

/** One orange under the duck's own fist, three satellite pistons and an order of freshly squeezed opposition. */
export function duckPress(set: Kitchen, tick: number) {
  const enter = ease.outCubic(tick / 43);
  const throwFruit = Math.sin(Math.PI * ease.linear((tick - 36) / 39));
  const bend =
    ease.inCubic((tick - 166) / 33) - ease.outBack((tick - 212) / 29);
  const sip =
    ease.inOutQuad((tick - 228) / 23) - ease.inOutQuad((tick - 264) / 14);
  const exit = ease.inQuad((tick - 272) / 30);
  const x = set.edge - (set.edge - 194) * enter + set.edge * exit;
  const y = set.floor - 67;
  const height = 209 - 20 * bend + 25 * sip;
  stuntPicture(
    set.duck,
    x - 22 * throwFruit - 23 * sip,
    y - 178 + 53 * bend - 17 * throwFruit + 22 * sip,
    height,
    0,
    (209 + 29 * sip) / height,
  );
  set.shadow(1, x, 88);
  set.press.visible = true;
  set.press.position.set(x, y);
  serve(set, tick);
  squeeze(set, tick);
  pistons(set, tick);
  pour(set, tick);
}
