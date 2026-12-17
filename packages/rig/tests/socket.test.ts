import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type Affine,
  createPose,
  IDENTITY_AFFINE,
  type Pose,
  type Rig,
  setupPose,
  solveSocket,
  solveWorld,
} from '../src/index.ts';
import { compiled, near } from './fixtures/arm.ts';
import { MINI } from './fixtures/mini.ts';
import { LEG_IMAGE, PONY, ponyLayer, SOLE } from './fixtures/pony.ts';
import {
  compose,
  inputAt,
  type Matrix,
  placed,
  rigMatrix,
  trace,
} from './support/pose-trace.ts';
import { refusal } from './support/refusal.ts';

function socket(r: Rig, p: Pose, name: string): number[] {
  const out = new Float64Array(6);
  solveSocket(r, p, name, out);
  return [...out];
}

function worldOf(r: Rig, p: Pose, bone: string): Matrix {
  const o = (r.boneIndex.get(bone) ?? 0) * 6;
  const w = (k: number) => p.world[o + k] ?? Number.NaN;
  return [w(0), w(1), w(2), w(3), w(4), w(5)];
}

void test('solveSocket places MINI heel at (20, 2) turned 0.5 on the knee, and follows a mirrored root at (100, 50)', () => {
  const r = compiled(MINI);
  const p = createPose(r);
  const heel = placed(20, 2, 0.5);
  const atRest = [...compose(worldOf(r, p, 'knee'), heel)];
  const root: Affine = { a: -1, b: 0, c: 0, d: 1, tx: 100, ty: 50 };
  solveWorld(r, p, root);
  const mirrored = [...compose(worldOf(r, p, 'knee'), heel)];
  const rest = createPose(r);
  assert.deepEqual(
    [socket(r, rest, 'heel').map(near), socket(r, p, 'heel').map(near)],
    [atRest.map(near), mirrored.map(near)],
  );
});

/** A trace part's placement in the rig container: x, y, rotation, width, height. */
type Placement = readonly [number, number, number, number, number];

/** How far socket `name` is, on any trace frame, from where `expected` puts it, over 1e-6. */
function socketDrift(
  name: string,
  expected: (rig: Matrix, part: (slot: string) => Placement) => Matrix,
): string[] {
  const r = compiled(PONY);
  const layer = ponyLayer(r);
  const p = createPose(r);
  const drift: string[] = [];
  trace.frames.forEach((frame, index) => {
    setupPose(r, p);
    layer(r, p, inputAt(index));
    solveWorld(r, p, { a: frame.facing, b: 0, c: 0, d: 1, tx: 0, ty: 0 });
    const rig = rigMatrix(frame);
    const part = (slot: string): Placement => {
      const [px = 0, py = 0, prot = 0, pw = 0, ph = 0] =
        frame.parts[slot] ?? [];
      return [px, py, prot, pw, ph];
    };
    const want = expected(rig, part);
    socket(r, p, name).forEach((got, k) => {
      if (Math.abs(got - (want[k] ?? 0)) > 1e-6)
        drift.push(`frame ${index} ${name}[${k}]: ${got} vs ${want[k]}`);
    });
  });
  return drift;
}

void test('the pony hats socket stands where PonyView puts its hat tower on all 90 trace frames: 6 px left of and 30 px above the head, turned with it, within 1e-6', () => {
  assert.deepEqual(
    socketDrift('hats', (rig, part) => {
      const [hx, hy, turn] = part('head');
      return compose(rig, placed(hx - 6, hy - 30, turn));
    }),
    [],
  );
});

void test('the pony hoof socket sits on the sole of the near front leg image, 0.985 down it and upright with it, on all 90 trace frames within 1e-6', () => {
  assert.deepEqual(
    socketDrift('hoof', (rig, part) => {
      const [lx, ly, turn, , height] = part('frontLeg2');
      const sole = (SOLE - LEG_IMAGE.pivot[1]) * height;
      return compose(compose(rig, placed(lx, ly, turn)), [1, 0, 0, 1, 0, sole]);
    }),
    [],
  );
});

void test('solveSocket refuses a socket the rig lacks, naming the nearest, and an out array shorter than six numbers, each as a RangeError', () => {
  const r = compiled(MINI);
  const p = createPose(r);
  solveWorld(r, p, IDENTITY_AFFINE);
  assert.deepEqual(
    [
      refusal(() => solveSocket(r, p, 'heal', new Float64Array(6))),
      refusal(() => solveSocket(r, p, 'heel', new Float64Array(4))),
    ],
    [
      "Rig 'mini' has no socket 'heal': did you mean 'heel'?",
      'solveSocket got an out array of 4 numbers: pass a Float64Array(6) for a b c d tx ty.',
    ],
  );
});
