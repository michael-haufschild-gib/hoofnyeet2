import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { fasten } from './fixtures';
import { plunge, scatter, type Clinic } from './ward';

function jaw(set: Clinic, tick: number, x: number, y: number) {
  const caught = set.held(2);
  const remove = caught ? ease.outCubic((tick - 179) / 37) : 0;
  const release = ease.inQuad((tick - 227) / 48);
  const tip = set.aim(2);
  const lip = set.gum.y;
  const originX = tip?.x ?? set.gum.x;
  const originY = tip?.y ?? lip;
  const sx = originX + (37 - originX) * remove + set.edge * release;
  const sy = originY + (47 - originY) * remove - 149 * release;
  const size = 251 * remove;
  stuntPicture(
    set.skeleton,
    sx,
    sy,
    size,
    -0.21 * (1 - remove) - 0.56 * release,
  );
  fasten(
    set.root,
    x,
    y + 32,
    set.gum.x + (sx - size * 0.28 - set.gum.x) * remove,
    lip + (sy - size * 0.21 - lip) * remove,
    1.25 - 0.5 * remove,
  );
  set.patients[1].carry(x + 46, y + 53, 58, -0.42, 16, 12, 1, 0);
  set.patients[2].carry(sx + size * 0.28, sy + 35, 70, 0.38, 26, 51);
  set.patients[3].carry(sx - size * 0.12, sy + 62, 63, -0.2, 30, 58);
  scatter(set, caught ? tick - 176 : -1, originX, originY, 0xffeda3);
}

function tug(tick: number) {
  if (tick < 57) return plunge(tick - 48, 25, 6);
  if (tick < 140) return plunge(tick - 66, 9, 36);
  return plunge(tick - 176, 36, 30);
}

/** The jaws close at the first two marks. Only a final extraction frees the whole skeleton. */
export function rootCanal(set: Clinic, tick: number) {
  const arrive = ease.outCubic(tick / 39);
  const lift = ease.outQuad((tick - 66) / 44);
  const pry = Math.sin(Math.PI * ease.linear((tick - 100) / 61));
  const snap = ease.outBack((tick - 179) / 39);
  const exit = ease.inQuad((tick - 227) / 48);
  const offset = (1 - arrive) * (358 + set.drop);
  const target = set.aim(tick < 57 ? 0 : tick < 140 ? 1 : 2);
  const hit = tug(tick);
  const lip = set.floor - 48 + offset + 71 * snap + 276 * exit;
  set.socket.visible = set.gum.visible = true;
  set.socket.position.set(-138, lip);
  set.socket.scale.set(0.89, 0.78);
  set.gum.position.set(-138, lip);
  set.gum.scale.set(0.9, 0.91 - 0.26 * hit);
  const rx = -138 + 61 * lift + 44 * snap + set.edge * exit + pry * 37;
  const ry = (lip - 104) * (1 - lift) - 57 * lift - 46 * snap - 149 * exit;
  const tx = rx + ((target?.x ?? -138) - rx) * hit;
  const ty = ry + ((target?.y ?? set.floor) - ry) * hit;
  const turn = -0.3 * lift + 0.64 * snap + 0.27 * hit + pry * 0.35;
  stuntPicture(set.tooth, tx, ty, 143 - 26 * hit, turn, 1 + 0.24 * hit);
  const seek = 1 - ease.outCubic(tick / 43);
  stuntPicture(
    set.pliers,
    tx + set.edge * seek,
    ty - 133 * seek,
    212 - 29 * hit,
    turn - 0.19,
    -1.27,
  );
  set.patients[0].carry(tx - 47, ty - 1, 58, turn, 12, 18, 1, 0);
  jaw(set, tick, tx, ty);
}

function kidneys(
  set: Clinic,
  tick: number,
  x: number,
  y: number,
  sold: boolean,
) {
  const offer = ease.outBack((tick - 21) / 24);
  const crush = plunge(tick - 185, 15, 10);
  for (let i = 0; i < set.kidneys.length; i++) {
    const part = set.kidneys[i];
    if (!part) continue;
    const fly = sold ? ease.outCubic((tick - 187 - i) / 64) : 0;
    const onset = i === 0 ? offer : fly;
    const turn = -2.56 + i * 1.04 + fly * 1.03;
    const orbit = 160 + (i % 2) * 44;
    const dx = x + (Math.cos(turn) * orbit - x) * fly;
    const dy = y + (5 + Math.sin(turn) * orbit * 0.56 - y) * fly;
    const size = (125 + (i % 2) * 24) * onset;
    const squeeze = 1 - 0.32 * crush;
    stuntPicture(part, dx, dy, size * squeeze, turn * fly, 1 / squeeze);
    set.patients[i]?.carry(
      dx + (i % 2 ? -47 : 39),
      dy - 25,
      58,
      turn * fly,
      23,
      45,
    );
  }
}

function auctioneer(set: Clinic, tick: number, hit: number, panic: number) {
  const arrive = (1 - ease.outBack(tick / 43)) * (480 + set.drop);
  const dx = -139 + 44 * hit - 111 * panic;
  const dy = -18 + arrive + 48 * hit + 131 * panic;
  stuntPicture(set.surgeon, dx, dy, 244, 0.09 + 0.24 * hit - 1.6 * panic);
  set.rostrum.visible = true;
  set.rostrum.scale.set(0.58, 0.66);
  set.rostrum.position.set(-136, 72 + arrive + 187 * panic);
  set.rostrum.rotation = -0.39 * panic;
  const gavel = set.gavel;
  const sin = Math.sin(gavel.rotation);
  const cos = Math.cos(gavel.rotation);
  // Sleeve seam on the left of the cell, measured from the hammer head.
  fasten(
    set.root,
    dx + 71,
    dy + 63,
    gavel.x - 133 * cos - 28 * sin,
    gavel.y - 133 * sin + 28 * cos,
    1.7,
  );
  set.root.visible = panic < 0.18;
}

/** The second blow costs the auctioneer his hammer hand. Every lot goes airborne. */
export function spareParts(set: Clinic, tick: number) {
  const second = tick >= 150;
  const hit = second ? plunge(tick - 185, 35, 26) : plunge(tick - 63, 32, 30);
  const target = set.aim(second ? 1 : 0);
  const x = target?.x ?? 146;
  const y = target?.y ?? set.floor;
  const sold = set.held(1);
  const panic = sold ? ease.outCubic((tick - 188) / 61) : 0;
  const exit = ease.inQuad((tick - 242) / 44);
  const arrive = (1 - ease.outBack(tick / 42)) * (480 + set.drop);
  const bid = Math.sin(Math.PI * ease.linear((tick - 89) / 74));
  const rx = 85 - 189 * panic - set.edge * exit - 43 * bid;
  const ry = -99 + arrive - 87 * panic + 71 * panic * panic;
  const turn = 0.29 + 1.29 * hit - 8 * panic - 0.68 * bid;
  stuntPicture(set.gavel, rx + (x - rx) * hit, ry + (y - ry) * hit, 211, turn);
  auctioneer(set, tick, hit, panic);
  kidneys(
    set,
    tick,
    130 + (x - 130) * hit,
    58 + (y - 58) * hit - 61 * bid,
    sold,
  );
  scatter(set, sold ? tick - 185 : -1, x, y, 0xffcd62);
}
