import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { fasten } from './fixtures';
import { scatter, type Clinic } from './ward';

function forceps(set: Clinic, tick: number, x: number, y: number, cap: number) {
  const seek = ease.outQuad(tick / 48);
  const lock = ease.outBack((tick - 48) / 18);
  const wrench = ease.inOutQuad((tick - 92) / 81);
  const loose = ease.inQuad((tick - 219) / 47);
  const angle = -0.22 + 0.18 * lock + 0.26 * wrench - 0.51 * loose;
  const height = 265 - 89 * lock + 63 * loose;
  const length = 102 + set.edge * (1 - seek) + set.edge * loose;
  stuntPicture(
    set.pliers,
    x + length * Math.cos(angle),
    y - cap * 0.15 + length * Math.sin(angle),
    height,
    angle,
    -267 / height,
  );
}

function jaw(set: Clinic, tick: number, x: number, y: number) {
  const remove = ease.outQuad((tick - 176) / 54);
  const release = ease.inQuad((tick - 219) / 57);
  const emerge = ease.outQuad((tick - 155) / 33);
  const sx = -45 + 151 * remove + set.edge * release;
  const sy = y + 51 - 95 * emerge - 88 * remove;
  const size = emerge * (136 + 120 * remove);
  stuntPicture(
    set.skeleton,
    sx,
    sy,
    size,
    -0.18 + 0.22 * remove - 0.7 * release,
  );
  const stretch = ease.outQuad((tick - 48) / 57);
  fasten(
    set.root,
    x + 15,
    set.tooth.y + 34,
    sx - size * 0.32,
    sy - size * 0.2,
    1 + 0.6 * (1 - stretch),
  );
  set.patients[1].carry(
    sx + size * 0.17,
    sy - 17,
    61,
    -0.04 - 0.36 * release,
    27,
    92,
  );
  set.patients[2].carry(sx + size * 0.32, sy + 55, 73, 0.38, 33, 123);
  set.patients[3].carry(sx - size * 0.17, sy + 65, 63, -0.2, 29, 141);
}

/** The molar comes loose on the second pull. Only the last wrench frees the skeleton. */
export function rootCanal(set: Clinic, tick: number) {
  const arrive = ease.outCubic(tick / 41);
  const tug = ease.outBack((tick - 48) / 18);
  const lift = ease.outQuad((tick - 66) / 45);
  const pull = ease.inQuad((tick - 111) / 65);
  const snap = ease.outBack((tick - 176) / 38);
  const exit = ease.inQuad((tick - 225) / 51);
  const offset = (1 - arrive) * (317 + set.drop);
  const shake = Math.sin(tick * 0.38) * (tug - lift + pull - snap);
  const lip =
    88 + offset + set.drop * 0.7 * (1 - lift) + snap * 69 + exit * 332;
  const tx =
    -113 + 19 * tug + 58 * lift + 26 * pull + 77 * snap + set.edge * exit;
  const ty =
    20 +
    offset +
    set.drop * 0.7 * (1 - lift) -
    37 * tug -
    29 * lift -
    32 * pull -
    18 * snap -
    191 * exit;
  const cap = 146 - 23 * snap;
  set.socket.visible = set.gum.visible = true;
  set.socket.position.set(-111, lip);
  set.gum.position.set(-111, lip);
  set.gum.scale.set(1, 1 - 0.18 * (tug - lift));
  stuntPicture(
    set.tooth,
    tx,
    ty,
    cap,
    -0.26 * lift + 0.14 * shake + 0.6 * snap,
  );
  set.patients[0].carry(tx - 46, ty - 4, 61, 0.41, 25, 108);
  jaw(set, tick, tx, lip);
  forceps(set, tick, tx, ty, cap);
  scatter(set, tick - 176, -73, 43, 0xffeda3);
}

function kidneys(set: Clinic, tick: number) {
  const offer = ease.outBack((tick - 24) / 24);
  const pile = ease.inOutQuad((tick - 129) / 74);
  for (let i = 0; i < set.kidneys.length; i++) {
    const part = set.kidneys[i];
    if (!part) continue;
    const fly = ease.outCubic((tick - 185 - i) / 64);
    const onset = i === 0 ? offer : fly;
    const turn = -2.56 + i * 1.04 + fly * 1.03;
    const orbit = (173 + (i % 2) * 43) * fly;
    const x = 151 - 119 * fly + Math.cos(turn) * orbit;
    const y = 22 + 17 * pile - 46 * fly + Math.sin(turn) * orbit * 0.68;
    const size = (145 + (i % 2) * 37) * onset;
    const squeeze = 1 - 0.21 * pile * (1 - fly);
    stuntPicture(part, x, y, size * squeeze, turn * fly, 1 / squeeze);
  }
}

function bids(set: Clinic, tick: number) {
  const paid = ease.outQuad((tick - 185) / 56);
  for (let i = 0; i < 4; i++) {
    const parcel = set.kidneys[i];
    const patient = set.patients[i];
    if (!parcel || !patient) continue;
    const x = i === 1 ? 213 : 164;
    patient.carry(
      x + (parcel.x - x) * paid,
      35 + (parcel.y - 34) * paid,
      51 + 19 * paid,
      parcel.rotation * 0.42,
      24,
      96,
    );
  }
}

/** The second blow costs the auctioneer his hammer hand. Every lot goes airborne. */
export function spareParts(set: Clinic, tick: number) {
  const up = ease.outBack(tick / 46);
  const knock = ease.inCubic((tick - 31) / 32);
  const pull = ease.outBack((tick - 63) / 45);
  const down = ease.inCubic((tick - 151) / 34);
  const panic = ease.outCubic((tick - 185) / 63);
  const exit = ease.inQuad((tick - 242) / 44);
  const hit = knock - pull + down;
  const arrive = (1 - up) * (410 + set.drop);
  const dx = -143 + 39 * hit - 104 * panic;
  const dy = -24 + arrive + 34 * hit + 111 * panic;
  stuntPicture(set.surgeon, dx, dy, 264, 0.09 + 0.23 * hit - 1.6 * panic);
  set.rostrum.visible = true;
  set.rostrum.position.set(-3, 100 + arrive + 172 * panic);
  set.rostrum.rotation = -0.24 * panic;
  const turn = -0.67 + 0.99 * hit;
  const hx = dx + 73 + 92 * Math.cos(turn) + 276 * panic + set.edge * exit;
  const hy = dy + 42 + 92 * Math.sin(turn) - 349 * panic + 72 * panic * panic;
  stuntPicture(set.gavel, hx, hy, 211, turn - 8 * panic);
  fasten(set.root, dx + 72, dy + 63, hx - 65, hy - 14, 1.7);
  set.root.visible = tick < 191;
  kidneys(set, tick);
  bids(set, tick);
  scatter(set, tick - 185, 115, 56, 0xffcd62);
}
