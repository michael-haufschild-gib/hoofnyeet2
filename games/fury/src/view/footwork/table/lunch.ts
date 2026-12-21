import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { linkUtensil } from './cutlery';
import type { Kitchen } from './kitchen';

function fonduePot(set: Kitchen, tick: number, plunge: number) {
  const land = ease.outCubic(tick / 46);
  const x = set.edge - (set.edge - 193) * land;
  const height = 220 - 17 * plunge;
  stuntPicture(set.pot, x, set.floor - 0.346 * height, height, 0, 220 / height);
  set.shadow(0, x, 81);
  const tossed = set.held(0) || set.held(1) || set.held(2);
  const splash = ease.linear((tick - (tick < 188 ? 126 : 198)) / 29);
  for (let i = 0; i < set.jets.length; i++) {
    const jet = set.jets[i];
    if (!jet) continue;
    jet.visible = tossed && splash > 0 && splash < 1;
    const side = i === 0 ? -1 : 1;
    const fling = ease.outQuad(splash);
    jet.position.set(x + side * 25, set.pot.y - 31);
    jet.rotation = side * (splash - 0.97);
    jet.scale.set(side * 0.51 * fling, fling * 1.13);
    jet.alpha = 1 - ease.inQuad(splash);
  }
}

function spreadTines(
  set: Kitchen,
  x: number,
  y: number,
  tx: number,
  ty: number,
  angle: number,
  hook: number,
) {
  const tine = set.rails[0];
  if (!tine) return;
  linkUtensil(
    tine,
    x + 62 * Math.sin(angle),
    y - 62 * Math.cos(angle),
    tx,
    ty,
    0.68 * (1 - hook),
  );
  tine.visible = set.diners[1].marked && hook < 1;
}

function skewer(
  set: Kitchen,
  tick: number,
  x: number,
  y: number,
  angle: number,
  plunge: number,
) {
  const hook = ease.outCubic((tick - 55) / 18);
  const shift =
    ease.inOutQuad((tick - 93) / 17) + ease.inOutQuad((tick - 157) / 18);
  const lift = ease.outQuad((tick - 203) / 23);
  const gap = (42 + 28 * lift) * (1 - 0.84 * plunge);
  const stretch = Math.sin(Math.PI * ease.linear((tick - 203) / 23));
  const h = (64 - 39 * plunge + 27 * stretch) * (0.89 + 0.11 * lift);
  for (let i = 0; i < 4; i++) {
    const who = set.diners[i],
      strand = set.strings[i];
    if (!who || !strand) continue;
    const rank = i < 2 ? i : 1 - i;
    const length = (rank + shift) * gap;
    let tx = x + length * Math.sin(angle);
    let ty = y - length * Math.cos(angle);
    if (i === 1) {
      const span = x + who.x - set.diners[0].x;
      const rise = y + who.y - set.diners[0].y;
      tx = span + (tx - span) * hook;
      ty = rise + (ty - rise) * hook;
      spreadTines(set, x, y, tx, ty, angle, hook);
    }
    who.carry(
      tx,
      ty,
      h,
      0.32 * Math.sin(tick * 0.1 + i),
      8,
      0,
      1 + 0.69 * plunge - 0.41 * stretch,
      0,
    );
    const dx = set.pot.x + (0.5 + rank) * 20 - tx;
    const dy = set.pot.y - 25 - ty;
    linkUtensil(
      strand,
      tx,
      ty,
      tx + dx,
      ty + dy,
      1.62 - 0.84 * ease.outQuad(dy / 103),
    );
    strand.visible = who.occupied && tick > 131 && dy > 0;
  }
}

// Each reach starts inside the live forecast window. A skipped frame needs no previous pose.
function opening(set: Kitchen, tick: number) {
  const hit = set.aim(0);
  const stab = ease.inCubic((tick - 27) / 28);
  const clear = ease.outQuad((tick - 59) / 17);
  const high = set.high - 14;
  const x = -166 + ((hit?.x ?? -150) + 166) * stab * (1 - clear);
  const y =
    high +
    (((hit?.y ?? set.floor - 37) - high) * stab - 151 * (1 - stab)) *
      (1 - clear);
  tines(set, tick, x, y, -0.35 * (1 - clear), 0);
}

function lunge(set: Kitchen, tick: number, finish: boolean, plunge: number) {
  const aim = set.aim(finish ? 2 : 1);
  const age = tick - (finish ? 188 : 116);
  const cross = finish ? 1 : ease.inOutQuad((age + 40) / 29);
  const lift = finish ? ease.outBack((age - 15) / 27) : 0;
  const stab = ease.inCubic((age + 28) / 28);
  const pull = ease.outQuad((age - 4) / 11);
  const clear = finish ? lift : ease.inQuad((age - 15) / 17);
  const high = set.high - 14;
  const a = -166 + 359 * cross;
  const x = a + ((aim?.x ?? 188) - a) * stab * (1 - pull) - 182 * lift;
  const rim = set.pot.y - 22;
  const after = (rim - high) * (1 - clear) + 28 * lift;
  const y =
    high +
    ((aim?.y ?? set.floor - 37) - high) * stab * (1 - pull) +
    after * pull;
  const angle =
    0.11 * stab * (1 - pull) + 0.86 * Math.sin(Math.PI * cross) + 1.53 * lift;
  tines(set, tick, x, y, angle, plunge);
}

function tines(
  set: Kitchen,
  tick: number,
  x: number,
  y: number,
  angle: number,
  plunge: number,
) {
  const size = 256 - 18 * plunge;
  stuntPicture(
    set.fork,
    x + 0.47 * size * Math.sin(angle),
    y - 0.47 * size * Math.cos(angle),
    size,
    angle,
  );
  skewer(set, tick, x, y, angle, plunge);
}

/** One long skewer takes both rows straight down into the pot, then tears a ladder of hot cheese out with them. */
export function fondueProcess(set: Kitchen, tick: number) {
  const plunge = Math.sin(
    Math.PI * ease.linear((tick - (tick < 188 ? 121 : 193)) / 21),
  );
  fonduePot(set, tick, plunge);
  if (tick < 76) opening(set, tick);
  else lunge(set, tick, tick >= 148, plunge);
}
