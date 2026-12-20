import { ease } from '../../../../../../packages/core/src/index';
import type { Graphics } from 'pixi.js';
import { stuntPicture } from '../scored';
import type { Kitchen } from './kitchen';

function hinge(part: Graphics, x: number, y: number, toX: number, toY: number) {
  const dx = toX - x;
  const dy = toY - y;
  part.position.set(x, y);
  part.rotation = Math.atan2(dy, dx);
  part.scale.set(Math.sqrt(dx * dx + dy * dy) / 100, 1);
}

function pour(set: Kitchen, tick: number) {
  const squash = ease.inQuad((tick - 170) / 29);
  const release = ease.linear((tick - 199) / 34);
  for (let i = 0; i < set.jets.length; i++) {
    const jet = set.jets[i];
    if (!jet) continue;
    jet.visible = squash > 0 && release < 1;
    jet.position.set(-78 - 91 * release, 87 - 23 * i - 57 * release);
    jet.scale.set(-squash * (0.65 + i * 0.45), squash * (1.35 + i * 0.51));
    jet.rotation = -0.45 * release + 0.35 - i * 0.21;
    jet.alpha = 1 - ease.inQuad(release);
  }
}

function squash(set: Kitchen, tick: number, x: number, y: number) {
  const squeeze = ease.inQuad((tick - 170) / 29);
  const dish = ease.outQuad((tick - 84) / 27);
  const bounce = Math.sin(Math.PI * dish);
  const slide = ease.outBack((tick - 24) / 62);
  const fall = -185 * (1 - slide);
  const flatten = 1 - 0.8 * squeeze - 0.22 * bounce;
  const height = 143 * flatten;
  const orangeY = y - 8 - height * 0.5 + fall;
  stuntPicture(
    set.orange,
    x,
    orangeY,
    height,
    -1.33 * (1 - slide),
    (1 + 0.18 * squeeze) / flatten,
  );
  set.upper.visible = true;
  set.upper.position.set(x, y - 20 - height + fall);
  for (let i = 0; i < set.eyes.length; i++) {
    const eye = set.eyes[i];
    if (!eye) continue;
    eye.visible = slide > 0.15;
    eye.position.set(x - 23 + 46 * i, orangeY - 21 * flatten);
    eye.scale.set(0.82, flatten);
    eye.rotation = i === 0 ? 0.24 : -0.24;
  }
  set.diners[0].carry(
    x,
    orangeY + 24 * flatten,
    64 * flatten,
    0,
    24,
    74,
    1 / flatten,
  );
  pour(set, tick);
}

function serve(set: Kitchen, tick: number) {
  const cup = ease.outBack((tick - 77) / 56);
  const cheer = ease.outBack((tick - 201) / 55);
  const fill = ease.outQuad((tick - 194) / 37);
  const exit = ease.inQuad((tick - 267) / 34);
  const x = -set.edge + (set.edge - 169) * cup + 106 * cheer - set.edge * exit;
  const y = 139 - 34 * cheer + 267 * exit;
  set.glass.visible = set.juice.visible = true;
  set.glass.position.set(x, y);
  const scale = 0.96 + 0.31 * cheer;
  set.glass.scale.set(scale);
  set.juice.position.set(x, y);
  set.juice.scale.set(scale, scale * fill);
  for (let i = 1; i < 4; i++) {
    const row = i === 1 ? -37 : -89;
    const offset = i === 1 ? 0 : i === 2 ? -24 : 24;
    set.diners[i]?.carry(
      x + offset * scale,
      y + row * scale,
      46 * scale,
      offset * 0.02,
      26 + i * 4,
      176 - 15 * i,
    );
  }
  const spread = ease.outBack((tick - 220) / 23);
  set.umbrella.visible = spread > 0;
  set.umbrella.position.set(x - 59 * scale, y - 152 * scale);
  set.umbrella.scale.set(spread * scale);
  set.umbrella.rotation = -0.49;
  const reach =
    ease.outQuad((tick - 214) / 32) * (1 - ease.inQuad((tick - 264) / 17));
  const sx = x + 33 * scale,
    sy = y - 166 * scale;
  set.straw.visible = true;
  hinge(
    set.straw,
    sx,
    sy,
    sx + 51 + (set.duck.x - 74 - sx) * reach,
    sy - 16 + (set.duck.y + 32 - sy) * reach,
  );
}

/** The duck cranks a chrome press. Three last guests splash into a cocktail for one. */
export function duckPress(set: Kitchen, tick: number) {
  const appear = ease.outBack(tick / 49);
  const bend = ease.inQuad((tick - 157) / 42);
  const sip = ease.outBack((tick - 199) / 46);
  const gone = ease.inQuad((tick - 272) / 30);
  const dx =
    set.edge -
    (set.edge - 165) * appear -
    41 * bend +
    38 * sip +
    set.edge * gone;
  const dy = -61 + 67 * bend - 49 * sip;
  const size = 245 - 12 * bend + 37 * sip;
  const turn = 0.15 * appear - 0.51 * bend + 0.24 * sip;
  stuntPicture(set.duck, dx, dy, size, turn);
  const discard = ease.inQuad((tick - 201) / 26);
  const y = 69 + (set.drop + 510) * (1 - ease.outCubic(tick / 37) + discard);
  set.press.visible = true;
  set.press.position.set(4, y);
  squash(set, tick, 4, y);
  const release = ease.outQuad((tick - 202) / 11);
  const x = 4,
    grip = set.upper.y - 73;
  set.lever.visible = tick >= 40;
  hinge(
    set.lever,
    x,
    grip,
    dx - 72,
    dy + 31 - 71 * turn + release * (grip - dy),
  );
  serve(set, tick);
}
