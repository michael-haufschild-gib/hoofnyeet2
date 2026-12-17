import assert from 'node:assert/strict';
import test from 'node:test';
import {
  channelAt,
  createPose,
  IDENTITY_AFFINE,
  playClip,
  type Pose,
  type Rig,
  sample,
  solveIk,
  solveWorld,
  type Track,
} from '../src/index.ts';
import { compiled, near } from './fixtures/arm.ts';
import {
  distance,
  limb,
  type LimbOptions,
  originOf,
  tipOf,
  turn,
} from './fixtures/limb.ts';
import { MINI } from './fixtures/mini.ts';
import { refusal } from './support/refusal.ts';

/** A fresh limb built from `o`, with constraint `ik` solved toward (tx, ty) by `mix` and the world solved. */
function solved(o: LimbOptions, ik: string, tx: number, ty: number, mix = 1) {
  const r = limb(o);
  const p = createPose(r);
  solveIk(r, p, ik, tx, ty, mix);
  solveWorld(r, p, IDENTITY_AFFINE);
  return { r, p };
}

function rotationOf(r: Rig, p: Pose, bone: string): number {
  return p.local[channelAt(r, bone, 'rotate')] ?? Number.NaN;
}

const point = (v: readonly [number, number]) => v.map(near);

void test('solveIk bends a 30 + 20 px limb so its tip lands on (40, 10): the lower bone turns acos(1/3), the upper aims the pair, both keep their lengths', () => {
  const { r, p } = solved({}, 'reach', 40, 10);
  const fold = Math.acos(1 / 3);
  const upper =
    Math.atan2(10, 40) -
    Math.atan2(20 * Math.sin(fold), 30 + 20 * Math.cos(fold));
  const hip = originOf(r, p, 'upper');
  const knee = originOf(r, p, 'lower');
  const tip = tipOf(r, p, 'lower');
  assert.deepEqual(
    [
      near(rotationOf(r, p, 'upper')),
      near(rotationOf(r, p, 'lower')),
      point(tip),
      near(distance(hip, knee)),
      near(distance(knee, tip)),
      Math.sign(turn(hip, knee, tip)),
    ],
    [near(upper), near(fold), [40, 10], 30, 20, 1],
  );
});

void test('solveIk moves the target bone to the target: the aim bone sits at (40, 10) in rig space through a turned base scaled 2', () => {
  const { r, p } = solved(
    {
      aimParent: 'base',
      base: { x: 5, y: 5, rotation: 0.5, scaleX: 2, scaleY: 2 },
    },
    'reach',
    40,
    10,
  );
  assert.deepEqual(
    [point(originOf(r, p, 'aim')), point(tipOf(r, p, 'lower'))],
    [
      [40, 10],
      [40, 10],
    ],
  );
});

void test('solveIk straightens the limb toward a target out of reach: at (100, 0) and (0, 80) the tip stops 50 px out along the line to it', () => {
  const east = solved({}, 'reach', 100, 0);
  const south = solved({}, 'reach', 0, 80);
  assert.deepEqual(
    [
      near(rotationOf(east.r, east.p, 'upper')),
      near(rotationOf(east.r, east.p, 'lower')),
      point(tipOf(east.r, east.p, 'lower')),
      near(rotationOf(south.r, south.p, 'upper')),
      near(rotationOf(south.r, south.p, 'lower')),
      point(tipOf(south.r, south.p, 'lower')),
    ],
    [0, 0, [50, 0], near(Math.PI / 2), 0, [0, 50]],
  );
});

void test('solveIk folds the limb fully toward a target inside its shortest reach: at (5, 0) the lower bone turns half a turn and the tip stops at (10, 0)', () => {
  const { r, p } = solved({}, 'reach', 5, 0);
  assert.deepEqual(
    [
      near(Math.abs(rotationOf(r, p, 'lower'))),
      near(rotationOf(r, p, 'upper')),
      point(tipOf(r, p, 'lower')),
    ],
    [near(Math.PI), 0, [10, 0]],
  );
});

void test('solveIk with bend -1 lands the tip on the same target with the knee mirrored across the line to it, turning counterclockwise', () => {
  const up = solved({ bend: 1 }, 'reach', 40, 10);
  const down = solved({ bend: -1 }, 'reach', 40, 10);
  const [kx, ky] = originOf(up.r, up.p, 'lower');
  const d = Math.hypot(40, 10);
  const along = (kx * 40 + ky * 10) / d;
  const mirrored: [number, number] = [
    (2 * along * 40) / d - kx,
    (2 * along * 10) / d - ky,
  ];
  const knee = originOf(down.r, down.p, 'lower');
  assert.deepEqual(
    [
      near(rotationOf(down.r, down.p, 'lower')),
      point(knee),
      point(tipOf(down.r, down.p, 'lower')),
      Math.sign(
        turn(
          originOf(down.r, down.p, 'upper'),
          knee,
          tipOf(down.r, down.p, 'lower'),
        ),
      ),
    ],
    [near(-Math.acos(1 / 3)), point(mirrored), [40, 10], -1],
  );
});

void test('solveIk blends by the rig mix times the call mix: mix 0 leaves the rotations at 0, a half from either side turns both bones halfway', () => {
  const full = solved({}, 'reach', 40, 10);
  const none = solved({}, 'reach', 40, 10, 0);
  const halfCall = solved({}, 'reach', 40, 10, 0.5);
  const halfRig = solved({ mix: 0.5 }, 'reach', 40, 10);
  const rotations = (s: { r: Rig; p: Pose }) => [
    rotationOf(s.r, s.p, 'upper'),
    rotationOf(s.r, s.p, 'lower'),
  ];
  assert.deepEqual(
    [
      rotations(none),
      point(originOf(none.r, none.p, 'aim')),
      rotations(halfCall).map(near),
      rotations(halfRig),
    ],
    [
      [0, 0],
      [40, 10],
      rotations(full).map((v) => near(v / 2)),
      rotations(halfCall),
    ],
  );
});

void test('solveIk turns a bone the short way round: from 3 rad toward a target at -3 rad a mix of 0.5 goes up through π, to 3 + (2π - 6) / 2', () => {
  const r = limb({ upper: { rotation: 3 } });
  const p = createPose(r);
  solveIk(r, p, 'point', 100 * Math.cos(-3), 100 * Math.sin(-3), 0.5);
  assert.equal(
    near(rotationOf(r, p, 'upper')),
    near(3 + (2 * Math.PI - 6) / 2),
  );
});

void test('solveIk on one bone points its x axis at the target: rotation π/2 toward (0, 40), less a shear of 0.3, and -π/2 when scaleX is -1', () => {
  const plain = solved({}, 'point', 0, 40);
  const sheared = solved({ upper: { shearX: 0.3 } }, 'point', 0, 40);
  const flipped = solved({ upper: { scaleX: -1 } }, 'point', 0, 40);
  const o = (flipped.r.boneIndex.get('upper') ?? 0) * 6;
  assert.deepEqual(
    [
      near(rotationOf(plain.r, plain.p, 'upper')),
      near(rotationOf(sheared.r, sheared.p, 'upper')),
      near(rotationOf(flipped.r, flipped.p, 'upper')),
      [
        near(flipped.p.world[o] ?? Number.NaN),
        near(flipped.p.world[o + 1] ?? Number.NaN),
      ],
    ],
    [near(Math.PI / 2), near(Math.PI / 2 - 0.3), near(-Math.PI / 2), [0, 1]],
  );
});

void test('solveIk lands the tip on (20, 25) under a base that is turned, squashed, sheared and mirrored, where bend 1 then turns counterclockwise', () => {
  const { r, p } = solved(
    {
      base: {
        x: -3,
        y: 2,
        rotation: 0.7,
        scaleX: 1.1,
        scaleY: -0.9,
        shearX: 0.2,
      },
    },
    'reach',
    20,
    25,
  );
  const tip = tipOf(r, p, 'lower');
  assert.deepEqual(
    [
      point(tip),
      Math.sign(turn(originOf(r, p, 'upper'), originOf(r, p, 'lower'), tip)),
    ],
    [[20, 25], -1],
  );
});

void test('solveIk lands the tip on (30, 35) when the upper bone has uneven scale 1.3 by 0.8 and a shear of 0.2, keeping its 39 px segment', () => {
  const { r, p } = solved(
    { upper: { scaleX: 1.3, scaleY: 0.8, shearX: 0.2 } },
    'reach',
    30,
    35,
  );
  assert.deepEqual(
    [
      point(tipOf(r, p, 'lower')),
      near(distance(originOf(r, p, 'upper'), originOf(r, p, 'lower'))),
    ],
    [[30, 35], 39],
  );
});

void test('solveIk lands the tip past the straight reach when the upper bone is scaled 0.6 by 1.2: the reach peaks at √1008 px at a fold of π/3 against 30 px straight, and targets 31 and 30.5 px out are met with the fold past π/3', () => {
  const upper = { scaleX: 0.6, scaleY: 1.2 };
  const far = solved(
    { upper },
    'reach',
    31 * Math.cos(0.4),
    31 * Math.sin(0.4),
  );
  const near30 = solved(
    { upper },
    'reach',
    30.5 * Math.cos(-1),
    30.5 * Math.sin(-1),
  );
  const peak = solved({ upper }, 'reach', 100, 0);
  assert.deepEqual(
    [
      point(tipOf(far.r, far.p, 'lower')),
      rotationOf(far.r, far.p, 'lower') > Math.PI / 3,
      point(tipOf(near30.r, near30.p, 'lower')),
      rotationOf(near30.r, near30.p, 'lower') > Math.PI / 3,
      near(rotationOf(peak.r, peak.p, 'lower')),
      point(tipOf(peak.r, peak.p, 'lower')),
    ],
    [
      point([31 * Math.cos(0.4), 31 * Math.sin(0.4)]),
      true,
      point([30.5 * Math.cos(-1), 30.5 * Math.sin(-1)]),
      true,
      near(Math.PI / 3),
      point([Math.sqrt(1008), 0]),
    ],
  );
});

void test('solveIk stops the tip at the longest reach toward (50, 0) when the upper bone is scaled 0.5 by 1.5: √1153.125 px out at a fold of acos(0.1875), not 25 px straight', () => {
  const { r, p } = solved(
    { upper: { scaleX: 0.5, scaleY: 1.5 } },
    'reach',
    50,
    0,
  );
  assert.deepEqual(
    [near(rotationOf(r, p, 'lower')), point(tipOf(r, p, 'lower'))],
    [near(Math.acos(0.1875)), point([Math.sqrt(1153.125), 0])],
  );
});

void test('solveIk lands the tip inside the folded reach when the upper bone is squashed: a 20 px upper at scaleY 0.5 over a 40 px lower is 20 px out folded but √(800/3) px at a fold of acos(-2/3), meets a target 18 px out before that fold and stops there toward one 10 px out', () => {
  const o = { upper: { length: 20, scaleY: 0.5 }, lower: { length: 40 } };
  const target: [number, number] = [18 * Math.cos(0.4), 18 * Math.sin(0.4)];
  const met = solved(o, 'reach', target[0], target[1]);
  const close = solved(o, 'reach', 10, 0);
  assert.deepEqual(
    [
      point(tipOf(met.r, met.p, 'lower')),
      rotationOf(met.r, met.p, 'lower') < Math.acos(-2 / 3),
      near(rotationOf(close.r, close.p, 'lower')),
      point(tipOf(close.r, close.p, 'lower')),
    ],
    [
      point(target),
      true,
      near(Math.acos(-2 / 3)),
      point([Math.sqrt(800 / 3), 0]),
    ],
  );
});

void test('solveIk on MINI after sampling its kick lands the sheared knee tip and the foot on (6, 24) at every quarter of the clip', () => {
  const r = compiled(MINI);
  const p = createPose(r);
  const tracks: Track[] = [];
  playClip(tracks, 0, 'kick');
  const landed = [0, 0.25, 0.5, 0.75].map((t) => {
    const track = tracks[0];
    if (track !== undefined) track.time = t;
    sample(r, tracks, 0, p);
    solveIk(r, p, 'reach', 6, 24, 1);
    solveWorld(r, p, IDENTITY_AFFINE);
    const o = (r.boneIndex.get('knee') ?? 0) * 6;
    const w = p.world;
    const tip = [
      (w[o] ?? 0) * 20 + (w[o + 4] ?? 0),
      (w[o + 1] ?? 0) * 20 + (w[o + 5] ?? 0),
    ];
    const foot = (r.boneIndex.get('foot') ?? 0) * 6;
    return [tip.map(near), [near(w[foot + 4] ?? 0), near(w[foot + 5] ?? 0)]];
  });
  assert.deepEqual(
    landed,
    Array.from({ length: 4 }, () => [
      [6, 24],
      [6, 24],
    ]),
  );
});

void test('solveIk refuses an unknown constraint with the nearest name, a target that is not finite and a mix outside 0..1, each as a RangeError', () => {
  const r = limb();
  const p = createPose(r);
  assert.deepEqual(
    [
      refusal(() => solveIk(r, p, 'reac', 0, 0, 1)),
      refusal(() => solveIk(r, p, 'reach', Number.NaN, 0, 1)),
      refusal(() => solveIk(r, p, 'reach', 0, 0, 1.5)),
      refusal(() => solveIk(r, p, 'reach', 0, 0, -0.1)),
    ],
    [
      "Rig 'limb' has no IK constraint 'reac': did you mean 'reach'?",
      "solveIk got target (NaN, 0) and mix 1: aim at a finite point in rig space, with a mix from 0 (the pose as it is) to 1 (the rig's own mix).",
      "solveIk got target (0, 0) and mix 1.5: aim at a finite point in rig space, with a mix from 0 (the pose as it is) to 1 (the rig's own mix).",
      "solveIk got target (0, 0) and mix -0.1: aim at a finite point in rig space, with a mix from 0 (the pose as it is) to 1 (the rig's own mix).",
    ],
  );
});
