import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Kitchen } from './kitchen';

function clinic(set: Kitchen, tick: number) {
  const enter = ease.outCubic(tick / 36);
  const squeeze =
    ease.inOutQuad((tick - 73) / 36) - ease.outBack((tick - 116) / 22);
  const spit =
    ease.outQuad((tick - 113) / 13) - ease.outQuad((tick - 126) / 18);
  const clear = ease.inQuad((tick - 228) / 48);
  const x =
    -set.edge +
    (set.edge - 196) * enter -
    7 * squeeze +
    10 * spit -
    set.edge * clear;
  const height = 214 - 29 * squeeze;
  const y = set.floor - 0.48 * height;
  stuntPicture(set.avocado, x, y, height, 0, (214 + 18 * squeeze) / height);
  set.shadow(0, x, 72);
  for (let i = 0; i < 2; i++) {
    const eye = set.eyes[i];
    if (!eye) continue;
    eye.visible = true;
    eye.position.set(x - 15 + i * 36, y - 0.25 * height - 11 * i);
    eye.rotation = (i === 0 ? 1 : -1) * (0.1 + 0.6 * squeeze);
    eye.scale.set(0.73, 0.81 - 0.58 * squeeze);
  }
  const chomp =
    ease.inQuad((tick - 172) / 14) - ease.outBack((tick - 186) / 14);
  const blast = ease.outQuad((tick - 188) / 40);
  const dx =
    set.edge * clear +
    191 +
    (set.edge - 191) * (1 - enter) +
    27 * chomp -
    8 * blast;
  const h = 207 - 47 * chomp + 21 * blast;
  stuntPicture(
    set.dentist,
    dx,
    set.floor - 0.48 * h,
    h,
    0,
    -(207 + 27 * chomp) / h,
  );
  set.shadow(1, dx, 87);
}

// A giant gold crown drops roots first and yanks the attached guest out of the dirt.
function extract(set: Kitchen, tick: number, i: 0 | 1) {
  const fall = ease.inQuad((tick - 9) / 31);
  const press = ease.outQuad((tick - 40) / 6);
  const pull = ease.outCubic((tick - 46) / 32);
  const squash = press * (1 - pull);
  const load = ease.inOutQuad((tick - 99) / 49);
  const swallow = ease.inQuad((tick - 149) / 26);
  const who = set.diners[i],
    tooth = set.teeth[i];
  if (!tooth) return;
  const aim = i === 0 ? set.aim(0) : who.marked ? who : undefined;
  const pos = aim?.x ?? 0;
  const y = aim?.y ?? set.floor;
  const orbit =
    (i === 0 ? -177 : 177) * (1 - load) + (i === 0 ? 112 : 218) * load;
  const tx = pos + (orbit - pos) * pull + (set.dentist.x - orbit) * swallow;
  const ty =
    y +
    (set.high - 126 - y) * (1 - fall) +
    (set.floor - y - 15) * squash +
    (set.high - y) * pull;
  const jaw = ty + (set.dentist.y + 25 - ty) * swallow;
  const height = aim ? 68 * (1 - swallow) : 0;
  stuntPicture(tooth, tx, jaw, height, 0.24 * Math.sin(tick / 9 + i) * pull);
  const stretch = 1 + 0.3 * Math.sin(Math.PI * pull);
  const face = who.tall * (1 - press) + 19 * squash + 55 * pull;
  who.carry(
    tx,
    jaw + 17 * pull,
    face * (1 - swallow) * stretch,
    0.17 * pull,
    1,
    0,
    1 + 2.5 * squash,
    0,
  );
}

function eject(set: Kitchen, tick: number, x: number, y: number) {
  if (!set.held(1) && !set.held(2)) return;
  for (let i = 0; i < set.teeth.length; i++) {
    const tooth = set.teeth[i];
    if (!tooth) continue;
    const k = ease.linear((tick - 189 - (i % 3) * 2) / 80);
    const tx = x + (i * 57 - 302) * k;
    const ty = y + k * (523 * k - 630 - 34 * (i % 5));
    stuntPicture(
      tooth,
      tx,
      ty,
      (29 + 39 * k) * ease.outQuad(k * 8) * ease.outQuad((1 - k) * 4),
      i - 7 * k,
    );
  }
}

// A low side bounce, a high lob over Buttercup, then a cannonball straight through the open mouth.
function pit(set: Kitchen, tick: number) {
  const launch = ease.inQuad((tick - 104) / 22);
  const left = set.aim(1),
    right = set.aim(2);
  const down = ease.outQuad((tick - 126) / 5);
  const firstX = left?.x ?? -151;
  const firstY = left?.y ?? set.floor - 44;
  const start = set.avocado.x - 9;
  const tx = start + (firstX - start) * launch;
  const ty =
    set.avocado.y +
    (firstY - set.avocado.y) * launch +
    (set.floor - 27 - firstY) * down;
  const toss = ease.linear((tick - 131) / 43);
  const across = ease.inOutQuad((tick - 137) / 31);
  const arc = 4 * toss * (1 - toss);
  const second = right?.x ?? 170;
  const x = tx + (second - tx) * across;
  const y =
    ty +
    ((right?.y ?? set.floor - 45) - ty) * toss -
    (set.floor - set.high - 4) * arc;
  const swallow = ease.inQuad((tick - 174) / 12);
  const fire = ease.inQuad((tick - 188) / 40);
  const jawX = set.dentist.x - 0.018 * set.dentist.width;
  const jawY = set.dentist.y + 0.127 * set.dentist.height;
  const px = x + (jawX - x) * swallow + 263 * fire;
  const py = y + (jawY - y) * swallow - 249 * fire;
  const h = 93 - 29 * launch + 19 * arc - 24 * swallow + 283 * fire;
  stuntPicture(set.pit, px, py, h, -11 * toss + fire * 5);
  const squash = down * (1 - arc) * (1 - toss);
  const stretch = 1 + 2.8 * squash;
  const stow = 1 - swallow;
  set.diners[2].carry(
    px - 39 * arc,
    py + 12 * arc,
    (57 - 37 * squash) * stow,
    -4 * toss,
    5,
    0,
    stretch,
    0,
  );
  set.diners[3].carry(
    px,
    py + 11,
    67 - 36 * swallow + 90 * fire,
    6 * fire,
    8,
    0,
    1 + 0.84 * swallow,
    0,
  );
  if (tick > 188) eject(set, tick, jawX, jawY);
}

/** Two extracted roots prime the dentist for an avocado stone that blows his teeth out. */
export function guacamolar(set: Kitchen, tick: number) {
  clinic(set, tick);
  extract(set, tick, 0);
  extract(set, tick, 1);
  pit(set, tick);
}
