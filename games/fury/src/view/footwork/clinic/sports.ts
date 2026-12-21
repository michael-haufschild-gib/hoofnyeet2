import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { fasten } from './fixtures';
import { plunge, scatter, type Clinic } from './ward';

function bonePins(set: Clinic, rollTick: number, entry: number) {
  let row = 0,
    start = 0;
  for (let i = 0; i < 10; i++) {
    if (i - start === 4 - row) {
      start = i;
      row++;
    }
    const pin = set.pins[i];
    if (!pin) continue;
    const roll = ease.linear((rollTick - (3 - row) * 2.5) / 73);
    const dx = i - start - (3 - row) * 0.5;
    const x = -151 + 14 * row + dx * 49;
    const force = i % 2 === 1 ? 1 : -1;
    const jump = roll * (592 * roll - 268 - 39 * (i % 7));
    const spread = force * (89 + (i % 5) * 86) + 174;
    stuntPicture(
      pin,
      x + spread * roll,
      entry - 101 + 22 * row + jump,
      77 + 9 * row + 92 * roll,
      force * (6 + i) * roll,
    );
  }
}

function ricochets(set: Clinic, tick: number, x: number, y: number) {
  const shock = ease.outQuad((tick - 207) / 56);
  set.patients[0].carry(
    x - 49 - 91 * shock,
    y - 31 - 63 * shock,
    58,
    -0.4 - 5 * shock,
    16,
    21,
    1,
    0,
  );
  set.patients[1].carry(
    x + 45 + 93 * shock,
    y - 35 - 64 * shock,
    60,
    0.29 + 6 * shock,
    17,
    19,
    1,
    0,
  );
  set.patients[2].carry(
    x,
    y - 65 - 66 * shock,
    56,
    0.02 - 5 * shock,
    20,
    32,
    1,
    0,
  );
  set.patients[3].carry(
    x - 71 - 145 * shock,
    y + 136 * shock,
    71,
    -1 - 4 * shock,
    23,
    55,
  );
  set.patients[4].carry(
    x + 74 + 137 * shock,
    y + 25 + 108 * shock,
    72,
    0.75 + 5 * shock,
    24,
    52,
  );
}

function hasBowled(set: Clinic) {
  for (let i = 0; i < set.patients.length; i++)
    if (set.patients[i]?.struck) return true;
  return false;
}

function bank(tick: number) {
  if (tick < 76) return plunge(tick - 51, 30, 22);
  if (tick < 150) return plunge(tick - 101, 25, 30);
  return plunge(tick - 191, 33, 13);
}

/** Three scoops, then the loaded pan hits the head pin and bowls over the entire rack. */
export function bedpanAlley(set: Clinic, tick: number) {
  const lay = ease.outCubic(tick / 43);
  const entry = (1 - lay) * (480 + set.drop);
  set.lane.visible = true;
  set.lane.scale.set(0.8, 0.53);
  set.lane.position.set(-19, entry - 15);
  const strike = hasBowled(set);
  const roll = strike ? tick - 207 : -1;
  bonePins(set, roll, entry);
  const i = tick < 76 ? 0 : tick < 150 ? 1 : 2;
  const target = set.aim(i);
  const hit = bank(tick);
  const load = ease.inOutQuad((tick - 51) / 69);
  const fire = ease.inQuad((tick - 131) / 59);
  const win = ease.outBack(roll / 34);
  const skid = strike ? 0 : ease.outQuad((tick - 194) / 57);
  const exit = ease.inQuad((tick - 249) / 45);
  const rx =
    -133 -
    set.edge * (1 - lay) +
    238 * load -
    214 * fire +
    111 * win +
    208 * skid +
    set.edge * exit;
  const ry = 56 - 57 * load - 34 * fire + 57 * win + 240 * skid + 316 * exit;
  const x = rx + ((target?.x ?? (i === 1 ? 133 : -128)) - rx) * hit;
  const y = ry + ((target?.y ?? set.floor) - ry) * hit;
  const spin =
    0.31 -
    0.94 * Math.sin(Math.PI * load) -
    0.73 * fire +
    0.51 * win +
    5 * skid;
  const size = 147 + 35 * load - 20 * hit + 102 * win;
  stuntPicture(set.bedpan, x, y, size, spin);
  ricochets(set, tick, x, y);
  const award = ease.outBack((roll - 7) / 22);
  set.gold.visible = strike && award > 0;
  set.gold.position.set(x + 92, y + 45);
  set.gold.rotation = 0.43 * award - 0.12;
  set.gold.scale.set(award);
  scatter(set, roll, -109, -35, 0xffd233);
}

function grandstand(set: Clinic, tick: number, hit: number) {
  const gather = ease.outBack(tick / 44);
  const landed = set.patients[2].struck;
  const split = landed ? ease.outQuad((tick - 209) / 66) : 0;
  const target = set.aim(2);
  const platform = set.floor - 54;
  const y = platform + ((target?.y ?? set.floor) - platform) * hit;
  for (let i = 0; i < set.rails.length; i++) {
    const rail = set.rails[i];
    if (!rail) continue;
    const dir = i === 0 ? -1 : 1;
    rail.visible = true;
    rail.position.set(
      dir * (124 + 224 * split),
      y + (1 - gather) * (352 + set.drop) - (193 + set.drop) * split,
    );
    rail.rotation = dir * split * 4;
    rail.scale.set(-dir, 0.82);
  }
  scatter(
    set,
    landed ? tick - 207 : -1,
    target?.x ?? 0,
    target?.y ?? y,
    0xe9984a,
  );
}

function railRiders(set: Clinic) {
  for (let i = 2; i < 5; i++) {
    const guest = set.patients[i];
    if (!guest?.occupied) continue;
    const rail = set.rails[guest.x < 0 ? 0 : 1];
    const dx = (i - 3) * 67;
    guest.carry(
      rail.x + dx * Math.cos(rail.rotation),
      rail.y + dx * Math.sin(rail.rotation),
      70,
      rail.rotation,
      19,
      61,
    );
  }
}

function saddle(
  set: Clinic,
  tick: number,
  x: number,
  y: number,
  size: number,
  tilt: number,
) {
  const buck = ease.linear((tick - 186) / 58);
  const jump = Math.sin(Math.PI * buck);
  const swing = Math.sin(Math.PI * ease.linear((tick - 86) / 70));
  const riderSize = size * 0.6;
  const tx = x + size * tilt * 0.39;
  const ty = y - size * 0.49 - 12 * jump;
  const riderTurn = tilt * 0.68 - 0.26 * jump;
  stuntPicture(set.surgeon, tx, ty, riderSize, riderTurn);
  const hatJump = 21 * jump + 32 * swing;
  stuntPicture(
    set.hat,
    tx + riderTurn * 49,
    ty - riderSize * 0.39 - hatJump,
    riderSize * 0.74,
    riderTurn - 0.22 - 0.32 * swing,
  );
  fasten(
    set.rein,
    tx - riderSize * 0.39,
    ty + 11,
    x - size * 0.28,
    y - 3,
    1.12,
  );
  fasten(
    set.root,
    tx + riderSize * 0.39,
    ty + 11,
    x + size * 0.28,
    y - 3,
    1.12,
  );
  for (let i = 0; i < 2; i++) {
    const boot = set.boots[i];
    if (!boot) continue;
    const side = i === 0 ? -1 : 1;
    boot.visible = true;
    boot.position.set(x + side * size * 0.33, y + 0.2 * size);
    boot.rotation = tilt - side * (0.19 + 0.42 * jump + 0.61 * swing);
    boot.scale.set((side * size) / 192, size / 192);
  }
}

function stamp(tick: number) {
  if (tick < 60) return plunge(tick - 34, 23, 23);
  if (tick < 160) return plunge(tick - 86, 26, 31);
  return plunge(tick - 207, 37, 31);
}

/** The surgeon digs a heel into each mark. The last stamp sends the crowd riding the rail. */
export function heartRodeo(set: Clinic, tick: number) {
  const enter = ease.outCubic(tick / 33);
  const across = ease.inOutQuad((tick - 34) / 52);
  const turn = ease.inOutQuad((tick - 86) / 59);
  const charge = ease.inOutQuad((tick - 145) / 62);
  const leap = ease.outBack((tick - 210) / 43);
  const exit = ease.inQuad((tick - 251) / 57);
  const i = tick < 60 ? 0 : tick < 160 ? 1 : 2;
  const aim = set.aim(i);
  const hit = stamp(tick);
  const focus = aim?.x ?? (i === 0 ? 153 : -153);
  const size = 185 - 24 * turn + 22 * charge + 54 * leap + 141 * exit;
  const rx =
    set.edge -
    (set.edge - 115) * enter -
    237 * across +
    215 * turn -
    89 * charge;
  const ry = 27 + 53 * leap - 318 * exit + 16 * Math.cos(Math.PI * 2 * turn);
  const x = rx + (focus - (focus > 0 ? 1 : -1) * size * 0.33 - rx) * hit;
  const y = ry + ((aim?.y ?? set.floor) - size * 0.2 - ry) * hit;
  const lean =
    0.33 -
    0.76 * across +
    0.69 * turn -
    0.36 * charge +
    0.17 * leap -
    0.92 * exit;
  grandstand(set, tick, i === 2 ? hit : 0);
  railRiders(set);
  stuntPicture(set.heart, x, y, size, lean, 1 + 0.13 * hit);
  saddle(set, tick, x, y, size, lean);
  set.patients[0].carry(
    x + 72,
    y + 43 - 131 * turn,
    64,
    -0.66 + 4 * turn,
    16,
    35,
  );
  set.patients[1].carry(
    x - 72,
    y + 38 - 117 * charge,
    62,
    0.66 - 5 * charge,
    17,
    41,
  );
}
