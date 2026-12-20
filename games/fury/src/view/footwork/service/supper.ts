import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Chapel } from './chapel';

function tug(d: Chapel, t: number, x: number, y: number, tension: number) {
  const cloth = d.cloth;
  cloth.visible = t < 252;
  if (!cloth.visible) return;
  const p = cloth.geometry.positions;
  const divisions = p.length / 4 - 1;
  for (let i = 0; i <= divisions; i++) {
    const u = i / divisions;
    const drag = ease.inQuad((t - 191 - 10 * (1 - u)) / 48);
    const span = 6 + 25 * drag;
    const crease = span * Math.sin(t * 0.18 - u * 12);
    const left = x + (u - 0.5) * 475 + drag * (d.edge + 275);
    const fall = 9 * Math.sin(u * 5 + t * 0.11) + crease;
    p[4 * i] = left;
    p[4 * i + 1] = y - 43 + fall + 47 * drag;
    p[4 * i + 2] = left - 21 * drag;
    p[4 * i + 3] = y + 85 + fall + 23 * tension;
  }
  cloth.geometry.getBuffer('aPosition').update();
}

function strip(d: Chapel, t: number, i: number, x: number, y: number) {
  const guest = d.pews[i];
  const pants = d.pants[i];
  if (!guest || !pants) return;
  const start = 211 + 2 * i;
  const launch = ease.outQuad((t - start) / 36);
  const flip = i % 2 === 0 ? -1 : 1;
  const spread = i - 2;
  const ankle = x + spread * 81;
  const jump = Math.sin(launch * Math.PI);
  const high = y - 77 + Math.sin(i * 1.7 + t * 0.16) * 6;
  guest.carry(
    ankle + spread * 64 * launch,
    high - (370 + d.drop) * launch,
    80 * (1 - launch),
    flip * (0.18 + launch * 7),
    12,
    54,
  );
  const fall = ease.inQuad((t - start - 4) / 30);
  const stretch = 1 + 0.17 * Math.sin(Math.PI * fall);
  const escape = ease.inCubic((t - 280 - i * 3) / 25);
  const slip = high + 16 - 45 * jump + 38 * fall + escape * 386;
  stuntPicture(
    pants,
    ankle,
    slip,
    t >= start ? 78 * stretch : 0,
    flip * (0.23 * jump + 0.09 * fall + escape * 2),
    1 / stretch,
  );
}

/** The congregation rises. Its trousers object on religious grounds. */
export function lastSupper(d: Chapel, t: number) {
  const entry = ease.outCubic(t / 82);
  const heave = ease.inOutQuad((t - 158) / 48);
  const x = d.edge * (1 - entry);
  const recoil = ease.outQuad((t - 211) / 10) - ease.outBack((t - 221) / 45);
  const y =
    56 + d.drop - 24 * heave + 18 * recoil + 132 * ease.inQuad((t - 271) / 43);
  stuntPicture(d.table, x, y + 57, 318, -recoil * 0.076, 1.43);
  tug(d, t, x, y, heave);
  for (let i = 0; i < 5; i++) strip(d, t, i, x, y);
}
