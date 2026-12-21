import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { plunge, scatter, type Clinic } from './ward';

function offspring(set: Clinic, tick: number, x: number, y: number) {
  const mark = set.aim(2);
  for (let i = 0; i < set.calves.length; i++) {
    const calf = set.calves[i];
    if (!calf) continue;
    const age = tick - 124 - i * 17;
    const pop = ease.outBack(age / 24);
    const run = ease.outQuad(age / 74);
    const bound = Math.sin(Math.PI * run);
    const onward = ease.inQuad((tick - 234 - 6 * i) / 51);
    const hit = plunge(tick - 201 - 7 * i, 28, 24);
    const end = 168 - i * 99 + set.edge * onward;
    const dx = x + (end - x) * run;
    const dy = y + (3 + 42 * i - y) * run - 104 * bound - 85 * onward;
    const cx = i === 0 ? (mark?.x ?? 157) : 136 - 97 * i;
    const cy = i === 0 ? (mark?.y ?? set.floor) : set.floor - 73 - i * 36;
    stuntPicture(
      calf,
      dx + (cx - dx) * hit,
      dy + (cy - dy) * hit,
      (174 - i * 25) * pop,
      0.48 * bound - 0.25 * run + 0.8 * hit + 0.25 * onward,
    );
  }
}

function examination(set: Clinic, tick: number, cx: number, cy: number) {
  const shatter =
    set.held(0) || set.held(1) ? ease.outBack((tick - 112) / 17) : 0;
  const toss = ease.inQuad((tick - 184) / 58);
  const second = tick >= 55;
  const aim = set.aim(second ? 1 : 0);
  const hit = second ? plunge(tick - 74, 19, 32) : plunge(tick - 36, 23, 16);
  const homeX = cx - 115 - 319 * toss;
  const homeY = cy + 352 * (1 - ease.outCubic(tick / 32)) + 352 * toss;
  const x = homeX + ((aim?.x ?? -147) - homeX) * hit;
  const y = homeY + ((aim?.y ?? set.floor) - homeY) * hit;
  const size = 234 - 71 * hit - 49 * toss;
  stuntPicture(set.scanner, x, y, size, -0.03 - toss * 2 - 0.19 * hit);
  const r = ease.linear((tick - 36) / 75);
  set.line.visible = r > 0 && r < 1;
  set.line.scale.set(size / 255);
  set.line.rotation = set.scanner.rotation;
  set.line.position.set(x, y + ((58 - 146 * r) * size) / 255);
  set.crack.visible = shatter > 0;
  set.crack.position.set(x, y - 9);
  set.crack.rotation = set.scanner.rotation;
  set.crack.scale.set((size * shatter) / 260);
  scatter(set, shatter > 0 ? tick - 124 : -1, x, y, 0x82edff);
}

function passengers(set: Clinic, tick: number) {
  const { x, y } = set.scanner;
  const air = ease.outQuad((tick - 201) / 58);
  set.patients[0].carry(x - 48, y - 34, 59, -0.27, 12, 11, 1, 0);
  set.patients[1].carry(x + 43, y - 36, 58, 0.23, 17, 19, 1, 0);
  set.patients[2].carry(x - 13, y + 30, 57, 0.12, 17, 9, 1, 0);
  const first = set.calves[0];
  set.patients[3].carry(
    first.x + 84 * air,
    first.y - 67 * air,
    65,
    -1.1 * air,
    16,
    19,
    1,
    0,
  );
  set.patients[4].carry(
    first.x - 67 * air,
    first.y - 96 * air,
    58,
    -6 * air,
    23,
    54,
  );
}

/** The X-ray dips to collect its patients. A smaller, angrier cow dives forehead first. */
export function cattleScan(set: Clinic, tick: number) {
  const enter = ease.outBack(tick / 35);
  const read = ease.inOutQuad((tick - 74) / 40);
  const hatch = ease.outBack((tick - 112) / 44);
  const chase = ease.inQuad((tick - 216) / 83);
  const buck = Math.sin(Math.PI * chase);
  const cx =
    -set.edge +
    (set.edge + 21) * enter +
    38 * read -
    89 * hatch +
    set.edge * chase;
  const cy = 12 - 8 * read - 27 * hatch - 42 * buck;
  stuntPicture(
    set.cow,
    cx,
    cy,
    287 + 44 * buck,
    0.1 * read - 0.36 * hatch + 0.46 * chase,
  );
  examination(set, tick, cx, cy);
  offspring(set, tick, set.scanner.x, set.scanner.y);
  passengers(set, tick);
}
