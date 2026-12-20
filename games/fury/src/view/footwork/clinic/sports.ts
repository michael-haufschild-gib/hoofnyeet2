import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { fasten } from './fixtures';
import { scatter, type Clinic } from './ward';

function bonePins(set: Clinic, tick: number, entry: number) {
  let row = 0,
    start = 0;
  for (let i = 0; i < 10; i++) {
    if (i - start === 4 - row) {
      start = i;
      row++;
    }
    const pin = set.pins[i];
    if (!pin) continue;
    const roll = ease.linear((tick - 191 - (3 - row) * 2.5) / 87);
    const dx = i - start - (3 - row) * 0.5;
    const x = -163 + 19 * row + dx * 53;
    const force = i % 2 === 1 ? 1 : -1;
    const jump = roll * (536 * roll - 269 - 47 * (i % 7));
    const spread = force * (89 + (i % 5) * 86) + 174;
    stuntPicture(
      pin,
      x + spread * roll,
      entry - 117 + 32 * row + jump,
      89 + 11 * row + 92 * roll,
      force * (6 + i) * roll,
    );
  }
}

function ricochets(set: Clinic, tick: number, x: number, y: number) {
  const bounce = ease.inOutSine((tick - 101) / 51);
  const hop = 52 * Math.sin(Math.PI * bounce);
  const shock = ease.outQuad((tick - 191) / 55);
  set.patients[0].carry(
    x - 46 + 136 * bounce + 87 * shock,
    y - 66 - 36 * bounce - hop - 28 * shock,
    68,
    -5 * bounce,
    17,
    78,
  );
  set.patients[1].carry(
    x + 42,
    y - 49 - 85 * shock,
    65,
    -0.32 + 6 * shock,
    22,
    64,
  );
  set.patients[2].carry(
    x - 28,
    y - 58 - 94 * shock,
    62,
    0.26 - 5 * shock,
    19,
    80,
  );
  set.patients[3].carry(
    x - 83 - 110 * shock,
    y - 112 * shock,
    72,
    -1 - 4 * shock,
  );
  set.patients[4].carry(
    x + 84 + 126 * shock,
    y - 28 + 108 * shock,
    76,
    0.75 + 5 * shock,
  );
}

function hasBowled(set: Clinic) {
  for (const patient of set.patients) if (patient.struck) return true;
  return false;
}

/** Cross two gutters with the pan, scatter exactly ten bone pins and bring on the gold. */
export function bedpanAlley(set: Clinic, tick: number) {
  const lay = ease.outCubic(tick / 43);
  const entry = (1 - lay) * (315 + set.drop);
  set.lane.visible = true;
  const runway = set.drop / 228;
  set.lane.scale.y = 1 + runway;
  set.lane.position.set(0, entry + 101 * runway);
  const strike = hasBowled(set);
  bonePins(set, strike ? tick : 0, entry);
  const bowl = ease.inOutQuad(tick / 51);
  const returnTrip = ease.inOutSine((tick - 51) / 50);
  const fire = ease.inQuad((tick - 101) / 90);
  const win = ease.outBack((tick - 191) / 41);
  const skid = strike ? 0 : ease.outQuad((tick - 191) / 58);
  const exit = ease.inQuad((tick - 249) / 45);
  const bank = Math.sin(Math.PI * returnTrip);
  const x =
    -set.edge +
    (set.edge - 58) * bowl +
    217 * returnTrip -
    267 * fire +
    81 * win +
    94 * skid +
    set.edge * exit;
  const y =
    110 -
    45 * bank -
    139 * fire +
    26 * win +
    116 * skid +
    set.drop * (1 - fire) +
    316 * exit;
  const spin =
    0.16 * bowl - 1.08 * bank - 0.72 * fire + 0.62 * win + 4.8 * skid;
  const size = 172 + 57 * returnTrip - 137 * fire + (strike ? 235 : 110) * win;
  ricochets(set, tick, x, y);
  stuntPicture(set.bedpan, x, y, size, spin);
  const award = ease.outBack((tick - 202) / 28);
  set.gold.visible = strike && award > 0;
  set.gold.position.set(x + 104, y + 56);
  set.gold.rotation = 0.43 * award - 0.12;
  set.gold.scale.set(award);
  scatter(set, strike ? tick - 191 : -1, -103, -56, 0xffd233);
}

function boots(
  set: Clinic,
  x: number,
  y: number,
  size: number,
  turn: number,
  kick: number,
) {
  for (let i = 0; i < 2; i++) {
    const boot = set.boots[i];
    if (!boot) continue;
    const side = i === 0 ? -1 : 1;
    const offset = size * 0.23 * side;
    boot.visible = true;
    boot.position.set(x + offset, y + offset * turn - size * 0.06);
    boot.rotation = turn - side * (0.27 + kick);
    boot.scale.set((side * size) / 207, size / 207);
  }
}

function grandstand(set: Clinic, tick: number) {
  const gather = ease.outBack(tick / 44);
  const scatter = ease.outQuad((tick - 207) / 66);
  for (let i = 0; i < set.rails.length; i++) {
    const rail = set.rails[i];
    if (!rail) continue;
    const dir = i === 0 ? -1 : 1;
    rail.visible = true;
    rail.position.set(
      dir * (128 + 224 * scatter),
      95 + (1 - gather) * (352 + set.drop) - 182 * scatter,
    );
    rail.rotation = dir * scatter * 4;
    rail.scale.x = -dir;
  }
  for (let i = 2; i < 5; i++) {
    const dx = (i - 3) * 177;
    set.patients[i]?.carry(
      dx * (1 + scatter),
      61 - 164 * scatter + (i % 2) * 69,
      73,
      (i - 3) * 6 * scatter,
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
  const buck = ease.linear((tick - 192) / 47);
  const jump = Math.sin(Math.PI * buck);
  const swing = Math.sin(Math.PI * ease.linear((tick - 86) / 70));
  const riderSize = size * 0.6;
  const tx = x + size * tilt * 0.45;
  const ty = y - size * 0.49 - 11 * jump;
  const riderTurn = tilt * 0.68 - 0.26 * jump;
  stuntPicture(set.surgeon, tx, ty, riderSize, riderTurn);
  const hatJump = 10 * jump + 17 * swing;
  stuntPicture(
    set.hat,
    tx + riderTurn * 49,
    ty - riderSize * 0.39 - hatJump,
    riderSize * 0.74,
    riderTurn - 0.22 - 0.32 * swing,
  );
  fasten(set.rein, tx - 51, ty + 11, x - 57, y - 3, 1.12);
  fasten(set.root, tx + 51, ty + 11, x + 57, y - 3, 1.12);
  boots(set, x, y, size, tilt, 0.63 * jump + 0.38 * swing);
}

function gallop(tick: number) {
  const cross = ease.linear((tick - 34) / 52);
  const bank = ease.linear((tick - 86) / 59);
  const land = ease.linear((tick - 145) / 62);
  return (
    Math.sin(cross * Math.PI) +
    0.88 * Math.sin(bank * Math.PI) +
    0.72 * Math.sin(land * Math.PI)
  );
}

/** A heart bucks beneath the surgeon. The second jump lifts his hat, the last one breaks the rail. */
export function heartRodeo(set: Clinic, tick: number) {
  const enter = ease.outCubic(tick / 34);
  const across = ease.inOutQuad((tick - 34) / 52);
  const turn = ease.inOutQuad((tick - 86) / 59);
  const charge = ease.inOutQuad((tick - 145) / 62);
  const leap = ease.outBack((tick - 207) / 47);
  const exit = ease.inQuad((tick - 251) / 57);
  const rise = gallop(tick);
  const x =
    set.edge -
    (set.edge - 121) * enter -
    254 * across +
    221 * turn -
    88 * charge;
  const y =
    102 +
    set.drop * (1 - charge) -
    112 * rise +
    4 * charge -
    28 * leap -
    318 * exit;
  const lean =
    0.33 -
    0.76 * across +
    0.69 * turn -
    0.36 * charge +
    0.17 * leap -
    0.92 * exit;
  const size = 193 - 32 * turn + 21 * charge + 82 * leap + 222 * exit;
  grandstand(set, tick);
  stuntPicture(set.heart, x, y, size, lean, 1 + 0.13 * (1 - rise) * (1 - leap));
  saddle(set, tick, x, y, size, lean);
  set.patients[0].carry(
    x - 69,
    y + 42 - 238 * turn,
    68,
    -0.66 + 4 * turn,
    22,
    77,
  );
  set.patients[1].carry(
    x + 72,
    y + 57 - 287 * charge,
    64,
    0.66 - 5 * charge,
    26,
    73,
  );
  scatter(set, tick - 207, 0, 66, 0xe9984a);
}
