import { ease } from '../../../../../../packages/core/src/index';
import type { RunningLink } from '../../scenery/showground/link';

/** Seconds from the final tooth to the catch. */
export const CATCH = 0.37;
/** Keep the tray offstage before the perk deal. */
export const RACE_TIME = 1.5;

const LIFT = 0.63;
const LEAP = 0.76;
const WIG = 1.08;
const SEAT = -40;
const FOOT = 50 / 144;

function lurch(x: number) {
  const p = ease.linear(x);
  return 4 * p * (1 - p);
}

function gather(link: RunningLink, t: number, span: number) {
  for (let i = 0; i < link.hoof.length; i++) {
    const hoof = link.hoof[i];
    if (!hoof) continue;
    const dir = i < 2 ? -1 : 1;
    const h = ease.linear((t - 0.014 * (i % 2)) / (CATCH - 0.018));
    const hop = Math.sin(22 * h + i);
    hoof.visible = true;
    hoof.x = 28 * (i - 1.5) + (1 - ease.outCubic(h)) * dir * (span + 54);
    hoof.y = SEAT + 9 - 25 * hop * hop * (1 - h);
    hoof.rotation = 0.67 * hop * (1 - h) + 0.14 * dir;
    hoof.scale.set(FOOT);
  }
}

function lift(link: RunningLink, t: number) {
  const load = ease.outCubic((t - CATCH) / 0.07);
  const spring = ease.outBack((t - CATCH - 0.08) / (LIFT - CATCH - 0.08));
  const crouch = lurch((t - LIFT) / (LEAP - LIFT));
  const pressure = load - spring + crouch * 0.67;
  const { casing } = link;
  casing.position.set(-14 * crouch, SEAT + 24 * pressure);
  casing.scale.set(1 + 0.21 * pressure, 1 - 0.46 * pressure);
  casing.rotation = -0.12 * pressure;
  for (let i = 0; i < link.hoof.length; i++) {
    const hoof = link.hoof[i];
    if (!hoof) continue;
    hoof.visible = true;
    const dir = i < 2 ? -1 : 1;
    hoof.x = (28 + 4 * pressure) * (i - 1.5) + casing.x;
    hoof.y = casing.y + 9;
    hoof.rotation = (0.14 - 0.87 * pressure) * dir;
    hoof.scale.set(FOOT, FOOT * (1 - 0.41 * pressure));
  }
}

function sprint(link: RunningLink, t: number, span: number) {
  const hop = ease.linear((t - LEAP) / (WIG - LEAP));
  const stride = ease.linear((t - WIG) / (RACE_TIME - WIG));
  const sprint = stride * (0.64 + 0.36 * stride);
  const arch = lurch(hop);
  const bound = lurch(stride * 2.6);
  const jump = Math.max(arch, bound);
  const pedal = ease.linear(stride * 4) * Math.sin(22 * t);
  const { casing } = link;
  const footfall = 163 + 26 * Math.min(1, (span - 290) / 100);
  const x = footfall * ease.outQuad(hop) + (span + 125 - footfall) * sprint;
  const y =
    SEAT -
    Math.min(164, span * 0.4) * ease.smoothstep(hop) -
    23 * arch -
    19 * bound -
    10 * pedal * pedal;
  const angle = -0.38 * arch + 0.12 * pedal;
  const co = Math.cos(angle),
    si = Math.sin(angle);
  casing.position.set(x, y);
  casing.scale.set(1 - 0.13 * jump, 1 + 0.05 * jump);
  casing.rotation = angle;
  link.gallop(t, jump);
  for (let i = 0; i < link.hoof.length; i++) {
    const hoof = link.hoof[i];
    if (!hoof) continue;
    const u = 28 * (i - 1.5) * casing.scale.x;
    hoof.visible = true;
    hoof.position.set(x + u * co - 9 * si, y + u * si + 9 * co);
    hoof.scale.set(FOOT);
    const plant = i < 2 ? -0.14 : 0.14;
    hoof.rotation = plant + (hoof.rotation - plant) * ease.smoothstep(hop * 4);
  }
}

/** All positions are mirrored by the same hinge, including the two pairs racing in. @hot */
export function race(link: RunningLink, t: number, span: number) {
  if (t < CATCH) {
    link.casing.position.set(0, SEAT);
    link.casing.rotation = 0;
    link.casing.scale.set(1);
    gather(link, t, span);
  } else if (t < LEAP) lift(link, t);
  else sprint(link, t, span);
}
