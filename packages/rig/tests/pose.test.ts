import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compileRig,
  createPose,
  dumpPose,
  IDENTITY_AFFINE,
  LOCAL_OFFSET,
  POSE_STRIDE,
  type Rig,
  type RigDef,
  setupPose,
  solveWorld,
  WORLD_OFFSET,
} from '../src/index.ts';
import { MINI } from './fixtures/mini.ts';
import { PONY } from './fixtures/pony.ts';

function compiled(def: RigDef): Rig {
  const result = compileRig(def);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

/** Two bones and two slots: a point on a quarter-turned tip, and a hidden slot. */
const DOT: RigDef = {
  id: 'dot',
  bones: [
    { name: 'root', parent: null, x: 1.5, y: -2, rotation: 0, length: 0 },
    {
      name: 'tip',
      parent: 'root',
      x: 10,
      y: 0,
      rotation: Math.PI / 2,
      length: 3,
    },
  ],
  slots: [
    { name: 'spot', bone: 'tip', attachment: 'spot', rgba: 0x80ff00ff },
    { name: 'gone', bone: 'root', attachment: null },
  ],
  skins: {
    default: { spot: { spot: { type: 'point', x: 0, y: 0, rotation: 0 } } },
  },
  clips: {},
};

void test('createPose holds MINI in its setup pose with the world solved at the origin and the draw order marked for a first sort', () => {
  const r = compiled(MINI);
  const p = createPose(r);
  const hip = r.boneIndex.get('hip') ?? -1;
  assert.deepEqual(
    {
      local: [...p.local],
      hip: [
        ...p.world.subarray(hip * POSE_STRIDE, hip * POSE_STRIDE + POSE_STRIDE),
      ],
      attachment: [...p.attachment],
      rgba: [...p.rgba],
      order: [...p.order],
      orderChanged: p.orderChanged,
    },
    {
      local: [...r.setup],
      hip: [
        Math.cos(1.5) * 1.2,
        Math.sin(1.5) * 1.2,
        -Math.sin(1.5),
        Math.cos(1.5),
        0,
        -10,
      ],
      attachment: [0, -1, 3],
      rgba: [0xffffffff, 0xff0000ff, 0xffffffff],
      order: [0, 1, 2],
      orderChanged: true,
    },
  );
});

void test('setupPose undoes edits to channels, attachments and tints, and sets orderChanged only when the draw order was not the setup order', () => {
  const r = compiled(MINI);
  const p = createPose(r);
  const knee = (r.boneIndex.get('knee') ?? -1) * POSE_STRIDE;
  p.orderChanged = false;
  p.local[knee + LOCAL_OFFSET.rotate] = 2;
  p.attachment[1] = 2;
  p.rgba[0] = 0;
  setupPose(r, p);
  const unchanged = p.orderChanged;
  p.order.set([2, 0, 1]);
  setupPose(r, p);
  assert.deepEqual(
    [
      unchanged,
      p.orderChanged,
      [...p.order],
      p.local[knee + LOCAL_OFFSET.rotate],
      [...p.attachment],
      p.rgba[0],
    ],
    [false, true, [0, 1, 2], 0.25, [0, -1, 3], 0xffffffff],
  );
});

void test('LOCAL_OFFSET and WORLD_OFFSET name the six numbers per bone in the order solveWorld reads and writes them', () => {
  const r = compiled(DOT);
  const p = createPose(r);
  const tip = POSE_STRIDE;
  p.local[tip + LOCAL_OFFSET.x] = 4;
  p.local[tip + LOCAL_OFFSET.scaleX] = 2;
  solveWorld(r, p, IDENTITY_AFFINE);
  const w = (key: keyof typeof WORLD_OFFSET) =>
    Math.round((p.world[tip + WORLD_OFFSET[key]] ?? Number.NaN) * 1e9) / 1e9;
  assert.deepEqual(
    [
      LOCAL_OFFSET,
      POSE_STRIDE,
      w('a'),
      w('b'),
      w('c'),
      w('d'),
      w('tx'),
      w('ty'),
    ],
    [
      { x: 0, y: 1, rotate: 2, scaleX: 3, scaleY: 4, shearX: 5 },
      6,
      0,
      2,
      -1,
      0,
      5.5,
      -2,
    ],
  );
});

void test('dumpPose prints a small rig with six decimals, slots in draw order, hidden slots as none and a tiny negative as 0.000000', () => {
  const r = compiled(DOT);
  const p = createPose(r);
  const setup = dumpPose(r, p);
  p.order.set([1, 0]);
  p.local[0] = -0.0000001;
  solveWorld(r, p, IDENTITY_AFFINE);
  assert.deepEqual(
    [setup, dumpPose(r, p)],
    [
      [
        'rig dot: 2 bones, 2 slots',
        'bone root: 1.500000 -2.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 1.500000 -2.000000',
        'bone tip: 10.000000 0.000000 1.570796 1.000000 1.000000 0.000000 | 0.000000 1.000000 -1.000000 0.000000 11.500000 -2.000000',
        'slot spot: spot 80ff00ff',
        'slot gone: none ffffffff',
        '',
      ].join('\n'),
      [
        'rig dot: 2 bones, 2 slots',
        'bone root: 0.000000 -2.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 0.000000 -2.000000',
        'bone tip: 10.000000 0.000000 1.570796 1.000000 1.000000 0.000000 | 0.000000 1.000000 -1.000000 0.000000 10.000000 -2.000000',
        'slot gone: none ffffffff',
        'slot spot: spot 80ff00ff',
        '',
      ].join('\n'),
    ],
  );
});

void test('dumpPose of MINI in its setup pose pins every inherit mode and the shear: hip turned 1.5 and stretched, knee sheared, foot upright, spur unscaled', () => {
  const r = compiled(MINI);
  assert.equal(
    dumpPose(r, createPose(r)),
    [
      'rig mini: 5 bones, 3 slots',
      'bone root: 0.000000 0.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 0.000000 0.000000',
      'bone hip: 0.000000 -10.000000 1.500000 1.200000 1.000000 0.000000 | 0.084885 1.196994 -0.997495 0.070737 0.000000 -10.000000',
      'bone knee: 20.000000 0.000000 0.250000 1.000000 1.000000 0.100000 | -0.262301 1.148679 -0.987486 -0.227603 1.697693 13.939880',
      'bone foot: 0.000000 30.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 0.000000 30.000000',
      'bone spur: 20.000000 0.000000 0.000000 1.000000 0.500000 0.000000 | -0.222619 0.974905 -0.487453 -0.111310 -3.548318 36.913462',
      'slot leg: thigh ffffffff',
      'slot shin: none ff0000ff',
      'slot mark: tip ffffffff',
      '',
    ].join('\n'),
  );
});

void test('dumpPose of the pony setup pose stands the body 57 px above the hooves, the hats 57 px above the body and the four legs hanging straight down from their hips', () => {
  const r = compiled(PONY);
  assert.equal(
    dumpPose(r, createPose(r)),
    [
      'rig pony: 10 bones, 7 slots',
      'bone root: 0.000000 0.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 0.000000 0.000000',
      'bone body: 0.000000 -57.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 0.000000 -57.000000',
      'bone tail: -63.000000 -1.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 -63.000000 -58.000000',
      'bone torso: 0.000000 0.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 0.000000 -57.000000',
      'bone head: 47.000000 -27.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 47.000000 -84.000000',
      'bone hats: 41.000000 -57.000000 0.000000 1.000000 1.000000 0.000000 | 1.000000 0.000000 0.000000 1.000000 41.000000 -114.000000',
      'bone backLeg1: -31.000000 5.000000 1.570796 1.000000 1.000000 0.000000 | 0.000000 1.000000 -1.000000 0.000000 -31.000000 -52.000000',
      'bone backLeg2: -40.000000 5.000000 1.570796 1.000000 1.000000 0.000000 | 0.000000 1.000000 -1.000000 0.000000 -40.000000 -52.000000',
      'bone frontLeg1: 27.000000 5.000000 1.570796 1.000000 1.000000 0.000000 | 0.000000 1.000000 -1.000000 0.000000 27.000000 -52.000000',
      'bone frontLeg2: 36.000000 5.000000 1.570796 1.000000 1.000000 0.000000 | 0.000000 1.000000 -1.000000 0.000000 36.000000 -52.000000',
      'slot tail: tail ffffffff',
      'slot backLeg1: straightLeg c6bca5ff',
      'slot frontLeg1: straightLeg c6bca5ff',
      'slot torso: torso ffffffff',
      'slot backLeg2: straightLeg ffffffff',
      'slot frontLeg2: straightLeg ffffffff',
      'slot head: head ffffffff',
      '',
    ].join('\n'),
  );
});
