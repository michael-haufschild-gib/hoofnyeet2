import { ease } from '../../../../../../packages/core/src/index';
import { commandShow } from '../../../sim/types/command';
import { stuntPicture } from '../scored';
import type { Chapel } from './chapel';

const SUPPER = commandShow('LRLRL.RX').strikes;
const VACANT = [126, 211, -126, 211, -217];

function tug(d: Chapel, t: number, x: number, top: number, tension: number) {
  const cloth = d.cloth;
  cloth.visible = t < 252;
  if (!cloth.visible) return;
  const p = cloth.geometry.positions;
  const divisions = p.length / 4 - 1;
  for (let i = 0; i <= divisions; i++) {
    const u = i / divisions;
    const drag = ease.inQuad((t - 211 - 7 * (1 - u)) / 34);
    const span = 6 + 25 * drag;
    const crease = span * Math.sin(t * 0.18 - u * 12);
    const left = x + (u - 0.5) * 475 + drag * (d.edge + 275);
    const fall = 9 * Math.sin(u * 5 + t * 0.11) + crease;
    p[4 * i] = left;
    p[4 * i + 1] = top - 43 + fall - 96 * drag;
    p[4 * i + 2] = left - 21 * drag;
    p[4 * i + 3] = top + 85 + fall + 23 * tension - 96 * drag;
  }
  cloth.geometry.getBuffer('aPosition').update();
}

// Keep one end stitched to the moving cloth and curl the other around a diner.
function hook(
  d: Chapel,
  i: number,
  age: number,
  x: number,
  top: number,
  tipX: number,
  tipY: number,
) {
  const fold = d.hooks[i];
  if (!fold || age < -26 || age > 23) return;
  fold.visible = true;
  const yank = ease.inQuad((age - 13) / 10);
  const reach = ease.inQuad((age + 26) / 26) * (1 - yank);
  const ox = x + 137 * yank;
  const tx = ox + (tipX - ox) * reach;
  const ty = top + (tipY - top) * reach;
  fold.position.set(tx, ty);
  const p = fold.geometry.positions;
  const normal = Math.atan2(top - ty, ox - tx);
  const across = 18 * Math.sin(normal);
  const down = 18 * Math.cos(normal);
  const twist = Math.cos(age * 0.11) * 29;
  const last = p.length / 4 - 1;
  for (let j = 0; j <= last; j++) {
    const v = j / last;
    const bow = reach * 4 * v * (1 - v);
    const cx = (ox - tx) * (1 - v) + twist * bow;
    const cy = (top - ty) * (1 - v) - 39 * bow;
    p[j * 4] = cx - across;
    p[j * 4 + 1] = cy + down;
    p[j * 4 + 2] = cx + across;
    p[j * 4 + 3] = cy - down;
  }
  fold.geometry.getBuffer('aPosition').update();
}

function strip(d: Chapel, t: number, i: number, top: number) {
  const guest = d.pews[i];
  if (!guest) return;
  const first = i < 2;
  const k = first ? i : i - 2;
  const age = t - (SUPPER[guest.strike]?.tick ?? 0);
  const target = d.seatAim(i);
  const spread = first ? i + 1 : i - 4;
  const stool = d.table.x + spread * 82;
  const x = target?.x ?? VACANT[i] ?? stool;
  const y = target?.y ?? d.floor - 8;
  const haul = ease.inOutQuad(age / 23);
  const start = 211 + 1.5 * i;
  const launch = ease.linear((t - start) / 36);
  const jump = ease.outQuad(launch);
  const across = x + (stool - x) * haul + spread * 55 * launch;
  const height =
    y + (top - 36 - y) * haul - 207 * haul * (1 - haul) - (288 + d.drop) * jump;
  hook(d, k, age, stool, top, across, height);
  const tilt = i % 2 === 0 ? -1 : 1;
  const press = ease.outQuad(age / 4) - ease.outQuad((age - 4) / 11);
  const size =
    (74 + 9 * Math.sin(Math.PI * launch)) *
    (1 - ease.inQuad((launch - 0.41) / 0.59));
  guest.carry(
    across,
    height,
    size * (1 - 0.36 * press),
    tilt * (0.52 * Math.sin(haul * Math.PI) + launch * 7),
    2,
    0,
    1 + 0.39 * press,
    0,
  );
  trousers(d, t, i, stool, top, x, y);
}

function trousers(
  d: Chapel,
  t: number,
  i: number,
  stool: number,
  top: number,
  x: number,
  y: number,
) {
  const pants = d.pants[i];
  if (!pants) return;
  const first = i < 2;
  const start = 211 + 1.5 * i;
  const tilt = i % 2 === 0 ? -1 : 1;
  const drop = ease.outQuad((t - start) / 30);
  const bounce = Math.sin(Math.PI * drop);
  const stretch = 1 + 0.37 * bounce;
  const escape = ease.inCubic((t - 277 - i * 3) / 25);
  const waist = first ? top - 31 : y;
  const slip = waist + (top - 32 - waist) * drop - 88 * bounce + escape * 386;
  stuntPicture(
    pants,
    first ? stool : x + (stool - x) * drop,
    slip,
    d.pews[i]?.occupied && t >= start ? 74 * stretch : 0,
    tilt * (0.41 * bounce + 0.09 * drop + escape * 2),
    1 / stretch,
  );
}

/** The congregation rises. Its trousers object on religious grounds. */
export function lastSupper(d: Chapel, t: number) {
  const entry = ease.outQuad((t - 22) / 60);
  const brake = ease.outBack((t - 82) / 30);
  const heave = ease.inOutQuad((t - 158) / 48);
  const catchAt = Math.max(0, (d.aim(0)?.x ?? 151) - 94);
  const x = (d.edge + 65) * (1 - entry) + catchAt * (1 - brake);
  const age = t < 158 ? t - 82 : t - 211;
  const recoil = ease.outQuad(age / 6) - ease.outBack((age - 6) / 31);
  const size = 284 - 63 * recoil + 21 * heave;
  const top = d.floor - (119 * size) / 288;
  const y = d.floor - (59 * size) / 288 + 282 * ease.inQuad((t - 279) / 34);
  stuntPicture(d.table, x, y, size, 0, (446 + 31 * recoil) / size);
  tug(d, t, x, top, heave);
  for (let i = 0; i < d.hooks.length; i++) {
    const fold = d.hooks[i];
    if (fold) fold.visible = false;
  }
  for (let i = 0; i < d.pews.length; i++) strip(d, t, i, top);
}
