import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { officeScraps, pinOfficeProp, type Office } from './desk';

const LAST_SWAT = 213;

function plugs(set: Office, tick: number, force: number) {
  for (let i = 0; i < set.leads.length; i++) {
    const cable = set.leads[i];
    if (!cable) continue;
    const side = i - 1;
    const kick = Math.sin(tick * 0.15 + i) * force;
    cable.visible = true;
    cable.position.set(set.rack.x + 45 * side, set.rack.y);
    cable.rotation = side * (1.18 + kick * 0.42) + Math.PI;
    cable.scale.set(1, 1.04 + 0.37 * kick);
  }
}

function lightning(set: Office, tick: number) {
  const on = ease.outQuad((tick - 196) / 9);
  const kick = ease.inQuad((tick - 209) / 26);
  for (let i = 0; i < set.bolts.length; i++) {
    const bolt = set.bolts[i],
      who = set.crowd[i + 3];
    if (!bolt || !who) continue;
    bolt.visible = who.struck && on > 0 && kick < 1;
    if (!bolt.visible) continue;
    const x = (set.cloud.x + who.x) * 0.5,
      y = set.cloud.y + 28;
    const dx = who.x - x,
      dy = who.y - y;
    bolt.position.set(x, y);
    bolt.rotation = Math.atan2(-dx, dy);
    bolt.scale.set(0.81, (on * (1 - kick) * Math.hypot(dx, dy)) / 100);
  }
}

// First the customers get plugged into their own server. A short circuit
// ejects two rows of them, in a high arc over the fighting lane.
function sockets(set: Office, tick: number, finale: number) {
  const { x: rack, y: row } = set.rack;
  const low = ease.inOutQuad((row - set.floor + 223) / 55);
  const lane = rack + Math.sign(rack) * Math.max(0, 180 - Math.abs(rack)) * low;
  for (let i = 0; i < 6; i++) {
    if (finale === LAST_SWAT && i === 3) continue;
    const rank = (i % 3) - 1;
    const u = ease.linear((tick - finale - 24 - 3 * rank) / 76);
    const dir = i % 2 === 0 ? -1 : 1;
    const start = lane + rank * 72;
    const x =
      start + (dir * (set.edge + rank * 79) - start) * ease.inOutQuad(u);
    const y =
      Math.min(set.floor - 71, row) +
      (i < 3 ? -39 : 25) -
      4 * u * (1 - u) * (set.floor - set.sky + i * 13);
    set.crowd[i]?.carry(x, y, 91, rank * 0.29 + dir * 4 * u, 21, 43, 1, 0);
  }
}

function delivery(set: Office, tick: number, crush: number, exit: number) {
  const first = set.aim(0),
    last = set.aim(1);
  const track = ease.inOutQuad((tick - 26) / 40);
  const fall = ease.inQuad(tick / 66);
  const drop = (fall + ease.outQuad(fall)) / 2;
  const jar = set.crowd[0].struck
    ? Math.sin(Math.PI * ease.linear((tick - 66) / 24))
    : 0;
  const seat = ease.outQuad((tick - 66) / 9);
  const pass = ease.inOutQuad((tick - 136) / 53);
  const slide = ease.inOutQuad((tick - 158) / 38);
  const hop = Math.sin(Math.PI * ease.linear((tick - 129) / 67));
  const width = 247 + 32 * crush;
  const height = 268 * (1 - 0.19 * jar - 0.62 * crush);
  const left = -194 + ((first?.x ?? -125) - (74 * width) / 288 + 194) * track;
  const right = 196 + ((last?.x ?? 158) - 157) * slide;
  const x = left + (right - left) * pass + set.edge * exit;
  const hit = (first?.y ?? set.floor - 42) - (78 * height) / 288;
  const y =
    hit +
    (set.floor - (119 * height) / 288 - hit) * seat -
    (set.floor * 2.4 + 403) * (1 - drop) -
    hop * (set.floor - set.sky - 69);
  stuntPicture(
    set.rack,
    x,
    y,
    height,
    0.22 * (1 - drop) - 0.31 * hop,
    width / height,
  );
  plugs(set, tick, jar + hop + crush);
}

/** Drop the rack, ferry the first load across the floor and compress both rows under a thunderhead. */
export function cloudStorage(set: Office, tick: number) {
  const hover = ease.outCubic((tick - 81) / 51);
  const fall = ease.inOutQuad((tick - 157) / 39);
  const crush = set.crowd[3].struck ? ease.outBack((tick - 196) / 26) : 0;
  const exit = ease.inQuad((tick - 254) / 45);
  delivery(set, tick, crush, exit);
  const target = set.aim(1);
  const squash = Math.sin(Math.PI * ease.linear((tick - 196) / 27));
  const height = 249 + 42 * fall - 63 * squash * crush;
  const start = set.sky + 56 - (1 - hover) * (set.floor * 1.6 + 497);
  const x = 137 + ((target?.x ?? 169) - 137) * fall;
  const y = start + ((target?.y ?? set.floor - 77) - start) * fall;
  pinOfficeProp(
    set.cloud,
    x,
    y - 59 * crush - 362 * exit,
    0,
    94,
    hover > 0 ? height : 0,
    -0.13 * (1 - fall),
    (249 + 42 * fall) / height,
  );
  lightning(set, tick);
  sockets(set, tick, 196);
  officeScraps(set, tick - 196, 3, 0x40dcff);
}

function slipper(
  set: Office,
  flip: number,
  veil: number,
  strike: number,
  force: number,
  travel: number,
) {
  const side = flip > 0 ? 1 : -1;
  const target = set.aim(strike);
  const tx = target?.x ?? side * 149;
  const ty = target?.y ?? set.floor - 51;
  const size = 204 - 55 * veil;
  // Solve backwards from the tip. The grip stays in Mum's lane even if
  // the customer was airborne or right underneath the rack.
  const span = (Math.hypot(168, 152) * size) / 288;
  const slope = Math.max(-0.9, Math.min(0.69, (118 - tx * side) / span));
  const swing = -Math.atan2(152, 168) - Math.acos(slope);
  const wind = -4.63 - 0.82 * veil;
  const angle = side * (wind + (swing - wind) * force);
  const hx = tx + side * span * slope;
  const hy = ty - span * Math.sqrt(1 - slope * slope);
  const x = 114 * flip * (1 - force) + hx * force + travel;
  const y =
    (set.floor - 145 + (set.sky - set.floor + 145) * veil) * (1 - force) +
    hy * force;
  // At the handoff the grip sits directly above her centre. Changing
  // facing there leaves the whole arm, including the wrist, in place.
  const lean = 0.33 * force - 0.14;
  const turn = lean + (Math.atan2(100, 26) - lean) * veil * veil;
  pinOfficeProp(set.mum, x, y, 100, -26, 244 - 72 * veil, side * turn, -side);
  pinOfficeProp(set.sandal, x, y, 66, 58, size, angle, side);
}

// One unhappy customer comes back up glued to the sole.
function stuck(set: Office, tick: number) {
  const guest = set.crowd[3];
  if (!guest.occupied) return;
  set.sandal.updateLocalTransform();
  const m = set.sandal.localTransform;
  const fit = ease.outQuad((tick - LAST_SWAT) / 9);
  guest.carry(
    m.tx - 102 * m.a - 94 * m.c,
    m.ty - 102 * m.b - 94 * m.d,
    guest.tall + (92 - guest.tall) * fit,
    (set.sandal.rotation - 2.3) * fit,
    1,
    0,
    1,
    0,
  );
}

function volley(
  set: Office,
  tick: number,
  flip: number,
  veil: number,
  strike: number,
  travel: number,
) {
  const target = set.aim(strike);
  const at = strike === 0 ? 34 : strike === 1 ? 108 : LAST_SWAT;
  const age = tick - at;
  const seat = strike === 0 ? 0 : strike === 1 ? 1 : 3;
  const force = ease.inOutQuad((age + 30) / 30) - ease.outQuad(age / 28);
  const recoil = set.crowd[seat].struck
    ? Math.sin(Math.PI * ease.linear(age / 28))
    : 0;
  const fold = set.crowd[seat].struck
    ? 0.24 * recoil + 0.66 * ease.outBack((tick - LAST_SWAT) / 27)
    : 0;
  const tall = (192 + 61 * veil) * (1 - fold);
  const x =
    182 * flip * (1 - force) +
    ((target?.x ?? 149 * flip) + 32 * flip) * force +
    travel;
  const y = set.floor - (119 * tall) / 288 - veil * (set.floor - set.sky - 81);
  stuntPicture(
    set.rack,
    x,
    y,
    tall,
    0.18 * flip * recoil,
    (203 + 51 * fold) / tall,
  );
  plugs(set, tick, fold + veil);
  slipper(set, flip, veil, strike, force, travel);
  stuck(set, tick);
  sockets(set, tick, LAST_SWAT);
  officeScraps(set, age, seat, 0xffba32);
}

/** Mum vaults behind the tumbling rack, switching hands on the way to the next lane. */
export function motherboard(set: Office, tick: number) {
  const cross = ease.inOutQuad((tick - 42) / 55);
  const back = ease.inOutQuad((tick - 128) / 55);
  const flip = 2 * (cross - back) - 1;
  const veil = Math.sin(Math.PI * (cross + 1 - back)) * -1;
  const strike = tick < 71 ? 0 : tick < 160 ? 1 : 2;
  const travel =
    -set.edge * (1 - ease.outCubic(tick / 24) + ease.inQuad((tick - 266) / 46));
  volley(set, tick, flip, veil, strike, travel);
}
