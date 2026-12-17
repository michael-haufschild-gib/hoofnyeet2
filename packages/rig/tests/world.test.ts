import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type Affine,
  type BoneDef,
  compileRig,
  createPose,
  IDENTITY_AFFINE,
  type Rig,
  solveWorld,
} from '../src/index.ts';

/** A bone at the origin in its parent, unturned; `more` overrides. */
function bone(
  name: string,
  parent: string | null,
  more: Partial<BoneDef> = {},
): BoneDef {
  return { name, parent, x: 0, y: 0, rotation: 0, length: 0, ...more };
}

function rigOf(bones: readonly BoneDef[]): Rig {
  const compiled = compileRig({
    id: 'test',
    bones,
    slots: [],
    skins: {},
    clips: {},
  });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.error));
  return compiled.value;
}

/** Each bone's world matrix after solveWorld from the setup pose, as [a, b, c, d, tx, ty]. */
function worlds(
  bones: readonly BoneDef[],
  root: Affine = IDENTITY_AFFINE,
): number[][] {
  const r = rigOf(bones);
  const p = createPose(r);
  solveWorld(r, p, root);
  return r.bones.map((_, i) => [...p.world.subarray(i * 6, i * 6 + 6)]);
}

/** Every entry of `actual` that differs from `expected` by more than 1e-12. */
function misses(
  actual: readonly (readonly number[])[],
  expected: readonly (readonly number[])[],
): string[] {
  return expected.flatMap((row, i) =>
    row.flatMap((want, k) => {
      const got = actual[i]?.[k] ?? Number.NaN;
      return Math.abs(got - want) <= 1e-12
        ? []
        : [`bone ${i}[${k}]: ${got}, expected ${want}`];
    }),
  );
}

const { cos, sin, PI, SQRT1_2 } = Math;

void test('solveWorld places a normal child through its turned parent: a quarter turn at (10, 20) puts a child 5 px along x at (10, 25), turned half round', () => {
  const actual = worlds([
    bone('root', null, { x: 10, y: 20, rotation: PI / 2 }),
    bone('arm', 'root', { x: 5, rotation: PI / 2 }),
  ]);
  assert.deepEqual(
    misses(actual, [
      [0, 1, -1, 0, 10, 20],
      [-1, 0, 0, -1, 10, 25],
    ]),
    [],
  );
});

void test('solveWorld passes a parent scale of (2, 3) to a normal child and its shear tilts only the child x axis, by π/4', () => {
  const actual = worlds([
    bone('root', null, { scaleX: 2, scaleY: 3 }),
    bone('flat', 'root', { x: 1, y: 1 }),
    bone('leaning', 'root', { shearX: PI / 4 }),
  ]);
  assert.deepEqual(
    misses(actual, [
      [2, 0, 0, 3, 0, 0],
      [2, 0, 0, 3, 2, 3],
      [2 * SQRT1_2, 3 * SQRT1_2, 0, 3, 0, 0],
    ]),
    [],
  );
});

void test('solveWorld keeps a noRotation child upright under a parent turned 0.5 rad and scaled 2, so the child turns only its own 0.25 rad at twice the size', () => {
  const actual = worlds([
    bone('root', null, { rotation: 0.5, scaleX: 2, scaleY: 2 }),
    bone('flag', 'root', { x: 10, rotation: 0.25, inherit: 'noRotation' }),
  ]);
  assert.deepEqual(
    misses(actual, [
      [2 * cos(0.5), 2 * sin(0.5), -2 * sin(0.5), 2 * cos(0.5), 0, 0],
      [
        2 * cos(0.25),
        2 * sin(0.25),
        -2 * sin(0.25),
        2 * cos(0.25),
        20 * cos(0.5),
        20 * sin(0.5),
      ],
    ]),
    [],
  );
});

void test('solveWorld drops a mirrored parent reflection from a noRotation child and keeps a stretch of (2, 1) along the parent axes', () => {
  const actual = worlds([
    bone('root', null),
    bone('mirror', 'root', { scaleX: -1 }),
    bone('upright', 'mirror', { rotation: 0.25, inherit: 'noRotation' }),
    bone('wide', 'root', { scaleX: 2 }),
    bone('stretched', 'wide', { rotation: 0.25, inherit: 'noRotation' }),
  ]);
  assert.deepEqual(
    misses(actual, [
      [1, 0, 0, 1, 0, 0],
      [-1, 0, 0, 1, 0, 0],
      [cos(0.25), sin(0.25), -sin(0.25), cos(0.25), 0, 0],
      [2, 0, 0, 1, 0, 0],
      [2 * cos(0.25), sin(0.25), -2 * sin(0.25), cos(0.25), 0, 0],
    ]),
    [],
  );
});

void test('solveWorld measures a noRotation child from the parent y axis when the parent x scale is 0, so the child keeps that axis and its length 2', () => {
  const actual = worlds([
    bone('root', null, { rotation: 0.5, scaleX: 0, scaleY: 2 }),
    bone('child', 'root', { rotation: 0.5, inherit: 'noRotation' }),
  ]);
  assert.deepEqual(
    misses(actual, [
      [0, 0, -2 * sin(0.5), 2 * cos(0.5), 0, 0],
      [0, 0, -2 * sin(0.5), 2 * cos(0.5), 0, 0],
    ]),
    [],
  );
});

void test('solveWorld gives a noScale child the parent turn of 0.5 rad but not its scale of 3, and still places it through the scaled parent', () => {
  const actual = worlds([
    bone('root', null, { rotation: 0.5, scaleX: 3, scaleY: 3 }),
    bone('ring', 'root', {
      x: 1,
      rotation: 0.25,
      scaleY: 0.5,
      inherit: 'noScale',
    }),
  ]);
  assert.deepEqual(
    misses(actual, [
      [3 * cos(0.5), 3 * sin(0.5), -3 * sin(0.5), 3 * cos(0.5), 0, 0],
      [
        cos(0.75),
        sin(0.75),
        -0.5 * sin(0.75),
        0.5 * cos(0.75),
        3 * cos(0.5),
        3 * sin(0.5),
      ],
    ]),
    [],
  );
});

void test('solveWorld keeps a mirrored parent reflection on a noScale child while dropping its scale of 2', () => {
  const actual = worlds([
    bone('root', null, { scaleX: 2, scaleY: -2 }),
    bone('mirrored', 'root', { rotation: 0.25, inherit: 'noScale' }),
    bone('normal', 'root', { rotation: 0.25 }),
  ]);
  assert.deepEqual(
    misses(actual, [
      [2, 0, 0, -2, 0, 0],
      [cos(0.25), -sin(0.25), -sin(0.25), -cos(0.25), 0, 0],
      [2 * cos(0.25), -2 * sin(0.25), -2 * sin(0.25), -2 * cos(0.25), 0, 0],
    ]),
    [],
  );
});

void test('solveWorld applies the root affine after the inherit modes, so a facing flip at (100, 50) mirrors a noRotation child too', () => {
  const facing: Affine = { a: -1, b: 0, c: 0, d: 1, tx: 100, ty: 50 };
  const actual = worlds(
    [
      bone('root', null, { x: 10, rotation: 0.3 }),
      bone('flag', 'root', { inherit: 'noRotation' }),
    ],
    facing,
  );
  assert.deepEqual(
    misses(actual, [
      [-cos(0.3), sin(0.3), sin(0.3), cos(0.3), 90, 50],
      [-1, 0, 0, 1, 90, 50],
    ]),
    [],
  );
});
