import { ease } from '../../../../../../packages/core/src/index';
import { ventImpulse } from '../../scenery/vents/marks';
import { stuntPicture } from '../scored';
import { pinOfficeProp, type Office } from './desk';

const PATH = [2, 1, 0, 3, 6, 7, 8, 5, 4] as const;
const SNAPSHOTS = [2, 5, 4, 8, 6, 0];
const CORNER = { x: -30, y: -29 };
const LAP = (236 - 103) / 8;

function grab(set: Office, square: number, tick: number) {
  const seat = SNAPSHOTS.indexOf(square);
  const tile = set.panels[square],
    who = set.crowd[seat];
  if (!tile || !who) return;
  const age = tick - (seat < 2 ? 103 : 236);
  const first = seat === 0 || seat === 2;
  const target = first ? set.aim(who.strike) : who;
  if (!target || (!first && !who.marked)) return;
  // Unannounced extra victims get a square only after the hit. Returning
  // tiles fly up the struck lane before joining the photograph overhead.
  const dip = ease.inOutQuad((age + 32) / 32) - ease.inOutQuad(age / 34);
  const steer = ease.outQuad(dip);
  tile.x += (target.x - tile.x) * steer;
  tile.y += (target.y - tile.y) * dip;
  const size = Math.min(1.15, target.tall / 85);
  tile.scale.set(
    tile.scale.x + (size - tile.scale.x) * dip,
    tile.scale.y + (size - tile.scale.y) * dip,
  );
  const fit = who.tall + (tile.scale.y * 92 - who.tall) * ease.outQuad(age / 9);
  who.carry(tile.x, tile.y, fit, tile.rotation, 1, 0, 1, 0);
}

function tiles(set: Office, tick: number, zoom: number) {
  for (let index = 0; index < PATH.length; index++) {
    const square = PATH[index] ?? 4;
    const panel = set.panels[square],
      pass = set.checks[square];
    if (!panel || !pass) continue;
    const dx = (square % 3) - 1,
      dy = Math.floor(square / 3) - 1;
    const reveal = ease.outQuad((tick - 31 - index * 3) / 33);
    const scatter = ease.inQuad((tick - 271 - index * 2) / 47);
    const at = tick - 103 - index * LAP;
    const mx = set.cow.x + dx * 105 * zoom + (dx * 342 - 77) * scatter;
    const my = set.cow.y + dy * 102 * zoom + (dy * 194 - 118) * scatter;
    const size = zoom * (1 - 0.13 * Math.sin(Math.PI * ease.linear(at / 10)));
    panel.visible = reveal > 0;
    panel.position.set(mx, my);
    panel.rotation = (1 - reveal) * 0.34 + scatter * (1 + index * 0.6);
    panel.scale.set(reveal * size, size);
    grab(set, square, tick);
    pass.visible = at >= 0;
    if (!pass.visible) continue;
    panel.updateLocalTransform();
    panel.localTransform.apply(CORNER, pass.position);
    pass.rotation = panel.rotation;
    pass.scale.set(panel.scale.y * (0.61 + 0.39 * ease.outBack(at / 10)));
  }
}

function point(set: Office, tick: number) {
  const current = ease.linear((tick - 103) / (8 * LAP)) * 8;
  const index = Math.floor(current);
  const a = set.panels[PATH[index] ?? 4],
    b = set.panels[PATH[index + 1] ?? 4];
  if (!a || !b) return;
  const t =
    index === 7
      ? ease.outQuad(current - index)
      : ease.inOutQuad(current - index);
  const reach = ease.outCubic((tick - 46) / 57);
  const press = ease.inOutQuad((tick - 236) / 28);
  const fling = ease.inQuad((tick - 272) / 31);
  const hop = Math.sin(Math.PI * (current - index));
  let tx = a.x + (b.x - a.x) * t + set.edge * (1 - reach);
  let ty = a.y + (b.y - a.y) * t - 22 * hop;
  const dive = ease.linear((ty - set.sky) / 184);
  const grip = -3.08 + 1.45 * ease.linear((tx + 93) / 186);
  const align = -0.77 + 0.21 * hop + (grip + 0.77) * dive;
  const last = set.aim(1);
  const turn = last ? ease.inOutQuad((tick - 201) / 25) : 0;
  const aim = align + (((last?.x ?? 0) < 0 ? -3.08 : -1.63) - align) * turn;
  if (press > 0) {
    const edge = set.correct.x - (80 / 288) * set.correct.width;
    const crown = set.correct.y - (97 / 288) * set.correct.height;
    tx += (edge - tx) * press + set.edge * fling;
    ty +=
      (crown - ty) * press -
      4 * (set.floor - set.sky - 67) * press * (1 - press) -
      110 * ease.outCubic((tick - 272) / 33) -
      187 * fling;
  }
  pinOfficeProp(
    set.hand,
    tx,
    ty,
    -109,
    -111,
    158 + 34 * hop,
    aim + (-3.08 - aim) * press + 3 * fling,
  );
}

/** The cursor collects suspects in live squares and posts the assembled mugshots with a spring-loaded button. */
export function captchaBeef(set: Office, tick: number) {
  const arrive = ease.outBack(tick / 80);
  const stamp = ease.outBack((tick - 236) / 28);
  const cheer = ease.outQuad((tick - 276) / 31);
  const exit = ease.inQuad((tick - 288) / 48);
  const zoom = Math.min(1, Math.max(0.63, (set.floor + 40) / 353));
  const x = -27 - set.edge * (1 - arrive) - 52 * exit;
  const y = set.sky + 42 * (1 - arrive) - 337 * exit;
  stuntPicture(
    set.cow,
    x,
    y,
    (374 + 65 * cheer) * zoom,
    0.23 * (1 - arrive) - 0.17 * cheer,
    1.1,
  );
  tiles(set, tick, zoom);
  const squash = 17 * ventImpulse(tick, 264, 272, 278);
  const height = 201 - 2 * squash;
  pinOfficeProp(
    set.correct,
    197,
    set.floor + 352 * exit,
    0,
    144,
    height * stamp,
    0.19 * (1 - stamp) + 0.37 * exit,
    (201 + squash) / height,
  );
  point(set, tick);
}
