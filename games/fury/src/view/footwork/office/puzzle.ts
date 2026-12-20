import { ease } from '../../../../../../packages/core/src/index';
import { ventImpulse } from '../../scenery/vents/marks';
import { stuntPicture } from '../scored';
import type { Office } from './desk';

const PATH = [2, 1, 0, 3, 6, 7, 8, 5, 4] as const;
const CORNER = { x: -30, y: -29 };
const LAP = (236 - 103) / 8;

function column(index: number) {
  return (index % 3) - 1;
}
function row(index: number) {
  return Math.floor(index / 3) - 1;
}

function tiles(set: Office, tick: number, x: number, y: number) {
  for (let index = 0; index < PATH.length; index++) {
    const square = PATH[index] ?? 4;
    const panel = set.panels[square],
      pass = set.checks[square];
    if (!panel || !pass) continue;
    const dx = column(square),
      dy = row(square);
    const reveal = ease.outQuad((tick - 31 - index * 3) / 33);
    const scatter = ease.inQuad((tick - 271 - index * 2) / 47);
    const at = tick - 103 - index * LAP;
    const mx = x + dx * 105 + (dx * 342 - 77) * scatter;
    const my = y + dy * 102 + (dy * 319 + 106) * scatter;
    const dip = Math.sin(Math.PI * ease.linear(at / 10));
    panel.visible = reveal > 0;
    panel.position.set(mx, my);
    panel.rotation = (1 - reveal) * 0.34 + scatter * (1 + index * 0.6);
    panel.scale.set(reveal * (1 - 0.13 * dip), 1 - 0.13 * dip);
    pass.visible = at >= 0;
    if (!pass.visible) continue;
    panel.updateLocalTransform();
    panel.localTransform.apply(CORNER, pass.position);
    pass.rotation = panel.rotation;
    pass.scale.set(panel.scale.y * (0.61 + 0.39 * ease.outBack(at / 10)));
  }
}

function point(set: Office, tick: number, x: number, y: number) {
  const current = ease.linear((tick - 103) / (8 * LAP)) * 8;
  const index = Math.floor(current);
  const a = PATH[index] ?? 4,
    b = PATH[index + 1] ?? 4;
  const t = ease.inOutQuad(current - index);
  const reach = ease.outCubic((tick - 46) / 57);
  const press = ease.inOutQuad((tick - 236) / 28);
  const fling = ease.inQuad((tick - 272) / 31);
  const hop = Math.sin(Math.PI * (current - index));
  let tx =
    x +
    105 * (column(a) + (column(b) - column(a)) * t) +
    set.edge * (1 - reach);
  let ty = y + 102 * (row(a) + (row(b) - row(a)) * t) - 22 * hop;
  if (press > 0) {
    const edge = set.correct.x - (80 / 288) * set.correct.width;
    const crown = set.correct.y - (97 / 288) * set.correct.height;
    tx += (edge - tx) * press + set.edge * fling;
    ty +=
      (crown - ty) * press -
      268 * press * (1 - press) -
      110 * ease.outCubic((tick - 272) / 33) -
      187 * fling;
  }
  const angle = -0.36 + 0.21 * hop - 2.72 * press + 3 * fling;
  const size = 158 + 34 * hop;
  const dx = (size * 109) / 288,
    dy = (size * 111) / 288;
  stuntPicture(
    set.hand,
    tx + dx * Math.cos(angle) - dy * Math.sin(angle),
    ty + dy * Math.cos(angle) + dx * Math.sin(angle),
    size,
    angle,
  );
}

function witnesses(set: Office, tick: number, x: number, y: number) {
  const launch = ease.outQuad((tick - 236) / 64);
  for (let i = 0; i < 6; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const px = i < 2 ? 138 : 84;
    const py = ((i % 3) - 1) * 87;
    set.crowd[i]?.carry(
      x + sign * (px + launch * 208),
      y + py + launch * (263 * launch - 373),
      64,
      sign * (0.27 + launch * 6),
      23,
      105,
    );
  }
}

/** A finger spirals over one portrait, checking off the ears first and the nose last. */
export function captchaBeef(set: Office, tick: number) {
  const arrive = ease.outBack(tick / 80);
  const stamp = ease.outBack((tick - 236) / 28);
  const cheer = ease.outQuad((tick - 276) / 31);
  const exit = ease.inQuad((tick - 288) / 48);
  const x = -57 - set.edge * (1 - arrive) - 52 * exit;
  const y = -5 + 42 * (1 - arrive) - 337 * exit;
  stuntPicture(
    set.cow,
    x,
    y,
    374 + 65 * cheer,
    0.23 * (1 - arrive) - 0.17 * cheer,
    1.1,
  );
  witnesses(set, tick, x, y);
  tiles(set, tick, x, y);
  // The plinth stays put as the finger loads the spring.
  const squash = 17 * ventImpulse(tick, 264, 272, 278);
  const height = 201 - 2 * squash;
  stuntPicture(
    set.correct,
    197,
    54 - (1 - stamp) * 431 + squash + 352 * exit,
    height * stamp,
    0.19 * (1 - stamp) + 0.37 * exit,
    (201 + squash) / height,
  );
  point(set, tick, x, y);
}
