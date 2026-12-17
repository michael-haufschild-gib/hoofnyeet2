import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type Affine,
  compileRig,
  createPose,
  type Pose,
  type Procedural,
  type Rig,
  setupPose,
  solveWorld,
} from '../src/index.ts';
import {
  LEG_IMAGE,
  LEG_LENGTH,
  PONY,
  PONY_FRAMES,
  type PonyInput,
  ponyLayer,
} from './fixtures/pony.ts';
import {
  compose,
  inputAt,
  type Matrix,
  placed,
  rigMatrix,
  trace,
} from './support/pose-trace.ts';

function pony(): Rig {
  const compiled = compileRig(PONY, PONY_FRAMES);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.error, null, 2));
  return compiled.value;
}

function posedAt(
  r: Rig,
  layer: Procedural<PonyInput>,
  p: Pose,
  index: number,
  facing: number,
) {
  setupPose(r, p);
  layer(r, p, inputAt(index));
  const root: Affine = { a: facing, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
  solveWorld(r, p, root);
}

/** Each slot's image as a world matrix of the unit square: bone, then attachment. */
function slotImage(
  r: Rig,
  p: Pose,
  slot: number,
): { name: string; matrix: Matrix } {
  const name = r.attachments[p.attachment[slot] ?? -1] ?? 'none';
  const image = PONY.skins.default?.[r.slots[slot] ?? '']?.[name];
  if (image?.type !== 'region') throw new Error(`slot ${slot} shows no region`);
  const o = (r.slotBone[slot] ?? 0) * 6;
  const w = p.world;
  const bone: Matrix = [
    w[o] ?? 0,
    w[o + 1] ?? 0,
    w[o + 2] ?? 0,
    w[o + 3] ?? 0,
    w[o + 4] ?? 0,
    w[o + 5] ?? 0,
  ];
  return {
    name,
    matrix: compose(
      bone,
      placed(image.x, image.y, image.rotation, image.w, image.h),
    ),
  };
}

void test('the pony rig compiles against its atlas into 10 bones (a hats bone beside the head) and the 7 slots of PonyView in its draw order', () => {
  const r = pony();
  assert.deepEqual(
    [r.bones, r.slots, Object.keys(trace.frames[0]?.parts ?? {})],
    [
      [
        'root',
        'body',
        'tail',
        'torso',
        'head',
        'hats',
        'backLeg1',
        'backLeg2',
        'frontLeg1',
        'frontLeg2',
      ],
      [
        'tail',
        'backLeg1',
        'frontLeg1',
        'torso',
        'backLeg2',
        'frontLeg2',
        'head',
      ],
      [
        'tail',
        'backLeg1',
        'frontLeg1',
        'torso',
        'backLeg2',
        'frontLeg2',
        'head',
      ],
    ],
  );
});

void test('the pony setup pose plus its procedural pose matches all 90 frames of the recorded trace at rest and along both kick curves within 1e-6', () => {
  const r = pony();
  const layer = ponyLayer(r);
  const p = createPose(r);
  const body = (r.boneIndex.get('body') ?? 0) * 6;
  const drift: string[] = [];
  const names: string[] = [];
  let compared = 0;
  trace.frames.forEach((frame, index) => {
    posedAt(r, layer, p, index, frame.facing);
    frame.rig.forEach((want, k) => {
      const got = p.local[body + k] ?? 0;
      compared += 1;
      if (Math.abs(got - want) > 1e-6)
        drift.push(`frame ${index} body[${k}]: ${got} vs ${want}`);
    });
    r.slots.forEach((slot, s) => {
      const part = frame.parts[slot];
      if (part === undefined)
        throw new Error(`frame ${index} has no part ${slot}`);
      const [px, py, prot, pw, ph, texture] = part;
      const want = compose(rigMatrix(frame), placed(px, py, prot, pw, ph));
      const got = slotImage(r, p, s);
      names.push(
        got.name === texture
          ? 'same'
          : `frame ${index} ${slot}: ${got.name} vs ${texture}`,
      );
      want.forEach((value, k) => {
        compared += 1;
        if (Math.abs((got.matrix[k] ?? 0) - value) > 1e-6)
          drift.push(
            `frame ${index} ${slot}[${k}]: ${got.matrix[k]} vs ${value}`,
          );
      });
    });
  });
  assert.deepEqual(drift, []);
  assert.deepEqual(
    names,
    Array.from({ length: 90 * 7 }, () => 'same'),
  );
  assert.equal(compared, 90 * (5 + 7 * 6));
});

void test('the pony leg image pivots at LEG_SIZE.anchorY 0.1 down its 23 x 58 px image, and its bone reaches the sole 0.985 down, 51.33 px', () => {
  assert.deepEqual(
    [
      LEG_IMAGE.pivot,
      LEG_IMAGE.w,
      LEG_IMAGE.h,
      Math.round(LEG_LENGTH * 100) / 100,
    ],
    [[0.5, 0.1], 23, 58, 51.33],
  );
});
