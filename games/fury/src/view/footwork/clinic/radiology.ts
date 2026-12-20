import { ease } from '../../../../../../packages/core/src/index';
import { stuntPicture } from '../scored';
import { scatter, type Clinic } from './ward';

function offspring(set: Clinic, tick: number, x: number, y: number) {
  for (let i = 0; i < set.calves.length; i++) {
    const calf = set.calves[i];
    if (!calf) continue;
    const age = tick - 124 - i * 17;
    const pop = ease.outBack(age / 24);
    const run = ease.outQuad(age / 79);
    const bound = Math.sin(Math.PI * run);
    const onward = ease.inQuad((tick - (237 - i * 3)) / 65);
    const end = 167 - 101 * i;
    const dx = x + (end - x) * run + set.edge * onward;
    const dy = y + (65 + 29 * i - y) * run - 109 * bound - 103 * onward;
    stuntPicture(
      calf,
      dx,
      dy,
      (178 - i * 23) * pop,
      0.46 * bound - 0.24 * run + 0.24 * onward,
    );
  }
}

function examination(set: Clinic, tick: number, x: number, y: number) {
  const shatter = ease.outBack((tick - 112) / 17);
  const throwTV = ease.inQuad((tick - 184) / 58);
  const size = 255 - 46 * throwTV;
  stuntPicture(set.scanner, x, y, size, -0.03 + throwTV * -2);
  const r = ease.linear((tick - 36) / 75);
  set.line.visible = r > 0 && r < 1;
  set.line.position.set(x, y + 58 - 146 * r);
  set.crack.visible = shatter > 0;
  set.crack.position.set(x, y - 9);
  set.crack.rotation = set.scanner.rotation;
  set.crack.scale.set((size * shatter) / 260);
}

function passengers(set: Clinic, tick: number, x: number, y: number) {
  const air = ease.outQuad((tick - 201) / 76);
  set.patients[0].carry(x - 71, y - 55, 66, -0.27);
  set.patients[1].carry(x + 43, y - 57, 57, 0.23);
  set.patients[2].carry(x - 42, y + 49, 53, 0.12);
  const first = set.calves[0];
  set.patients[3].carry(
    first.x + 167 * air,
    first.y - 42 - 142 * air,
    63,
    5 * air,
    22,
    120,
  );
  set.patients[4].carry(
    first.x + 92 * air,
    first.y - 18 - 217 * air,
    57,
    -6 * air,
    26,
    78,
  );
}

/** An X-ray on the flank cracks, then a much angrier little herd breaks out through the glass. */
export function cattleScan(set: Clinic, tick: number) {
  const enter = ease.outBack(tick / 35);
  const lift = ease.outCubic((tick - 36) / 38);
  const read = ease.inOutQuad((tick - 74) / 40);
  const hatch = ease.outBack((tick - 112) / 44);
  const chase = ease.inQuad((tick - 216) / 83);
  const buck = Math.sin(Math.PI * chase);
  const cx =
    -set.edge +
    (set.edge + 21) * enter +
    38 * read -
    112 * hatch +
    set.edge * chase;
  const cy = 12 + set.drop * (1 - lift) - 8 * read - 27 * hatch - 42 * buck;
  stuntPicture(
    set.cow,
    cx,
    cy,
    306 + 44 * buck,
    0.1 * read - 0.36 * hatch + 0.46 * chase,
  );
  const drop = ease.inQuad((tick - 184) / 58);
  const x = cx - 126 - 22 * lift + 49 * hatch - 286 * drop;
  const y = cy + 356 * (1 - enter) + 29 * hatch + 342 * drop;
  examination(set, tick, x, y);
  offspring(set, tick, x, y);
  passengers(set, tick, x, y);
  scatter(set, tick - 124, x, y, 0x82edff);
}
