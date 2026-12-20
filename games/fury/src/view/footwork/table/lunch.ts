import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import type { Kitchen } from './kitchen';

function strand(set: Kitchen, i: number, x: number, y: number, tick: number) {
  const string = set.strings[i];
  if (!string) return;
  const dx = set.pot.x + (i - 1.5) * 27 - x;
  const dy = set.pot.y - 22 - y;
  string.visible = tick > 116 && dy > 0;
  string.position.set(x, y);
  string.rotation = -Math.atan2(dx, dy);
  string.scale.set(
    1.8 - 0.9 * ease.outQuad(dy / 95),
    Math.sqrt(dx * dx + dy * dy) / 100,
  );
}

function dip(set: Kitchen, tick: number, x: number, y: number) {
  const spread = ease.outQuad((tick - 75) / 49);
  const stretch = ease.outBack((tick - 192) / 39);
  for (let i = 0; i < set.diners.length; i++) {
    const who = set.diners[i];
    if (!who) continue;
    const along = i - 1.5;
    const tilt = along * 0.32;
    const dx = along * (51 + 25 * stretch);
    const tx = x + dx + (i < 2 ? 51 * (1 - spread) : 0);
    const ty = y + Math.abs(dx) * 0.26;
    who.carry(
      tx,
      ty,
      66 + 13 * stretch,
      tilt + 0.28 * Math.sin((tick + i * 11) / 14),
      22,
      43,
    );
    if (who.strike >= 0) strand(set, i, tx, ty, tick);
  }
}

function splashing(set: Kitchen, tick: number) {
  const age = tick - (tick >= 188 ? 188 : 116);
  const drop = ease.linear(age / 46);
  for (let i = 0; i < set.jets.length; i++) {
    const jet = set.jets[i];
    if (!jet) continue;
    jet.visible = drop > 0 && drop < 1;
    jet.position.set(set.pot.x, set.pot.y - 38);
    const fling = ease.outQuad(drop);
    const dir = i === 0 ? -1 : 1;
    jet.scale.set(dir * fling, fling * 1.7);
    jet.rotation = dir * (drop - 0.56);
    jet.alpha = 1 - ease.inQuad(drop);
  }
}

/** Skewer two, drag them through the curds twice, lift the whole jury on stretching threads. */
export function fondueProcess(set: Kitchen, tick: number) {
  const land = ease.outBack(tick / 42);
  const stab = ease.inQuad((tick - 25) / 30);
  const sweep = ease.inOutQuad((tick - 55) / 61);
  const scoop = ease.linear((tick - 116) / 72);
  const lift = ease.outBack((tick - 188) / 47);
  const exit = ease.inQuad((tick - 253) / 36);
  const jump = Math.sin(Math.PI * sweep);
  const high = Math.sin(Math.PI * scoop);
  const x = -148 + 238 * sweep + 71 * high - 90 * lift;
  const y =
    -241 +
    309 * stab +
    set.drop * stab * (1 - sweep) -
    169 * jump -
    154 * high -
    8 * sweep -
    185 * lift -
    241 * exit;
  const tilt = -0.28 + 0.95 * jump + 0.45 * high + 1.28 * lift;
  const roll = 0.99 + 0.09 * Math.sin(Math.PI * scoop);
  stuntPicture(
    set.fork,
    x + 98 * Math.sin(tilt),
    y - 98 * Math.cos(tilt),
    248,
    tilt,
  );
  stuntPicture(
    set.pot,
    91 - 91 * lift,
    349 - 266 * land + 26 * lift + (264 + set.drop) * exit,
    322 * roll,
    0.09 * high,
    1 / roll,
  );
  dip(set, tick, x, y);
  splashing(set, tick);
}

function molars(set: Kitchen, tick: number) {
  for (let i = 0; i < set.teeth.length; i++) {
    const tooth = set.teeth[i];
    if (!tooth) continue;
    const k = ease.linear((tick - 174 - (i % 3) * 1.3) / 98);
    const dir = i % 2 === 0 ? 1 : -1;
    const speed = i * 41 + 38;
    const x = 141 + dir * speed * k - 312 * k;
    const y = -17 + k * (556 * k - 287 - 53 * (i % 5));
    stuntPicture(
      tooth,
      x,
      y,
      k > 0 && k < 1 ? 23 + 48 * k : 0,
      dir * (i + 6 * k),
    );
  }
}

function spit(set: Kitchen, tick: number, mouthX: number, mouthY: number) {
  const bolt = ease.inQuad((tick - 126) / 48);
  const gulp = ease.outQuad((tick - 174) / 15);
  const comeBack = ease.inQuad((tick - 189) / 58);
  const startX = set.avocado.x - 9;
  const startY = set.avocado.y + 5;
  const tx = startX + (mouthX - startX) * bolt;
  const ty = startY + (mouthY - startY) * bolt - 39 * 4 * bolt * (1 - bolt);
  const pitX = tx + 355 * comeBack;
  const pitY = ty - 230 * comeBack;
  const size = 103 - 25 * bolt - 78 * gulp + 470 * comeBack;
  stuntPicture(set.pit, pitX, pitY, size, -8 * bolt - 3 * comeBack);
  set.diners[2].carry(pitX, pitY - 26, size * 0.65, bolt * 3, 17, 85);
}

function victims(set: Kitchen, tick: number, dx: number, dy: number) {
  const juggle = ease.outQuad((tick - 174) / 76);
  const hop = Math.sin(Math.PI * ease.linear((tick - 72) / 49));
  set.diners[0].carry(
    set.avocado.x + 52 - hop * 26,
    set.avocado.y - 68 - 89 * hop,
    68,
    -0.45 + hop,
  );
  set.diners[1].carry(
    dx + 65 + 236 * juggle,
    dy - 29 - 218 * juggle - 66 * hop,
    64,
    0.3 - 6 * juggle,
  );
  set.diners[3].carry(
    dx - 76 - 187 * juggle,
    dy + 36 + 124 * juggle,
    82,
    6 * juggle,
    22,
    89,
  );
}

/** The swallowed pit punches through the dentist and past the camera, trailing molars. */
export function guacamolar(set: Kitchen, tick: number) {
  const arrive = ease.outBack(tick / 40);
  const wind = ease.inOutQuad((tick - 73) / 53);
  const snap = ease.outBack((tick - 126) / 25);
  const thud = ease.outBack((tick - 174) / 27);
  const clear = ease.inQuad((tick - 229) / 45);
  const ax =
    -set.edge +
    (set.edge - 134) * arrive -
    37 * wind +
    59 * snap -
    set.edge * clear;
  const ay =
    14 -
    22 * arrive +
    15 * wind -
    25 * snap +
    0.48 * set.drop * (1 - ease.outQuad((tick - 40) / 61));
  const pull = 1 + 0.14 * wind - 0.17 * snap;
  stuntPicture(
    set.avocado,
    ax,
    ay,
    263 / pull,
    -0.23 * wind + 0.29 * snap,
    pull * pull,
  );
  for (let i = 0; i < set.eyes.length; i++) {
    const eye = set.eyes[i];
    if (!eye) continue;
    eye.rotation = 0.17;
    eye.visible = true;
    eye.position.set(ax - 30 + 41 * i, ay - 67 + 9 * i);
    eye.scale.set(0.8, 1 - 0.86 * (wind - snap));
  }
  const dx =
    set.edge -
    (set.edge - 146) * arrive -
    16 * wind +
    35 * thud +
    set.edge * clear;
  const dy =
    -42 -
    8 * wind +
    52 * thud +
    206 * clear +
    0.31 * set.drop * (1 - ease.outQuad((tick - 40) / 49));
  const recoil = Math.sin(Math.PI * ease.linear((tick - 174) / 29));
  stuntPicture(
    set.dentist,
    dx,
    dy,
    268 - 57 * recoil,
    -0.14 + 0.31 * wind + 0.17 * thud,
    -1 - 0.18 * recoil,
  );
  spit(set, tick, dx - 3, dy + 25);
  victims(set, tick, dx, dy);
  molars(set, tick);
}
