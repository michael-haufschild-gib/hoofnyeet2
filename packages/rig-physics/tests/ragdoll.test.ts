import assert from 'node:assert/strict';
import test from 'node:test';
import { loadPhysics } from '../../physics/src/index.ts';
import { createPose, type RigDef } from '../../rig/src/index.ts';
import { Ragdoll } from '../src/index.ts';
import { compiled, DOLL } from './fixtures/doll.ts';
import {
  angleOf,
  FACING_LEFT,
  matrixOf,
  near,
  onBone,
  originOf,
  poseAt,
  readBack,
  rows,
  SPEC,
  STEP_S,
  WORLD,
} from './support/doll.ts';

const physics = await loadPhysics();

void test('readInto right after fromPose gives back the launch pose: every bone within 1e-3 px and 1e-5 of now, facing right or mirrored left', () => {
  const r = compiled();
  for (const root of [undefined, FACING_LEFT]) {
    const world = physics.world(WORLD);
    const now = poseAt(r, 'gallop', 0.4, root);
    const ragdoll = Ragdoll.fromPose(
      world,
      r,
      now,
      poseAt(r, 'gallop', 0.4 - STEP_S, root),
      STEP_S,
      SPEC,
    );
    const back = createPose(r);
    ragdoll.readInto(back);
    for (const name of r.bones) {
      const [a, b, c, d, tx, ty] = matrixOf(r, back, name);
      const [ea, eb, ec, ed, etx, ety] = matrixOf(r, now, name);
      near(
        [a ?? 0, b ?? 0, c ?? 0, d ?? 0],
        [ea ?? 0, eb ?? 0, ec ?? 0, ed ?? 0],
        1e-5,
        name,
      );
      near([tx ?? 0, ty ?? 0], [etx ?? 0, ety ?? 0], 1e-3, name);
    }
    assert.equal(rows(world).length, 4);
    world.free();
  }
});

void test('fromPose spawns one body per physics entry and launches each at (now - prev) / dtS: the root sliding 60 px/s, the torso tipping 0.2 rad/s', () => {
  const r = compiled();
  const world = physics.world(WORLD);
  const now = poseAt(r, 'gallop', 0.5);
  const prev = poseAt(r, 'gallop', 0.5 - STEP_S);
  Ragdoll.fromPose(world, r, now, prev, STEP_S, SPEC);
  const [torso, head, foreleg, hindleg] = rows(world);
  assert.deepEqual(
    rows(world).map((row) => row[0]),
    [1, 2, 3, 4],
  );
  const middle = (m: number[]) => [
    (m[4] ?? 0) + (m[0] ?? 0) * 20,
    (m[5] ?? 0) + (m[1] ?? 0) * 20,
  ];
  const [nx = 0, ny = 0] = middle(matrixOf(r, now, 'torso'));
  const [px = 0, py = 0] = middle(matrixOf(r, prev, 'torso'));
  near(
    [torso?.[4] ?? 0, torso?.[5] ?? 0, torso?.[6] ?? 0],
    [(nx - px) / STEP_S, (ny - py) / STEP_S, 0.2],
    1e-3,
    'torso vx, vy, w',
  );
  assert.ok(
    Math.abs((torso?.[4] ?? 0) - 59.6) < 0.05,
    `the torso centre runs at the root's 60 px/s less its tip, ${torso?.[4]}`,
  );
  const swing =
    (angleOf(r, now, 'foreleg') - angleOf(r, prev, 'foreleg')) / STEP_S;
  near(
    [foreleg?.[6] ?? 0, hindleg?.[6] ?? 0, head?.[6] ?? 0],
    [swing, 0.2, 0.2],
    1e-4,
    'spins',
  );
  assert.ok(swing > 1, `the foreleg swings at ${swing} rad/s`);
  world.free();
});

void test('each body sits on its bone: a box or capsule centred on the bone middle and the head hull on its centre of area, turned a quarter turn back', () => {
  const r = compiled();
  const world = physics.world(WORLD);
  const now = poseAt(r, 'gallop', 0);
  Ragdoll.fromPose(world, r, now, now, STEP_S, SPEC);
  const [torso, head, foreleg] = rows(world);
  const [, , , , ttx = 0, tty = 0] = matrixOf(r, now, 'torso');
  near(
    [torso?.[1] ?? 0, torso?.[2] ?? 0, torso?.[3] ?? 0],
    [ttx + 20, tty, -Math.PI / 2],
    1e-4,
    'torso',
  );
  const [fa = 0, fb = 0, , , ftx = 0, fty = 0] = matrixOf(r, now, 'foreleg');
  near(
    [foreleg?.[1] ?? 0, foreleg?.[2] ?? 0, foreleg?.[3] ?? 0],
    [ftx + fa * 15, fty + fb * 15, 1.5 - Math.PI / 2],
    1e-4,
    'foreleg',
  );
  assert.deepEqual([torso?.[4], torso?.[5], torso?.[6]], [0, 0, 0]);
  const [ha = 0, hb = 0, hc = 0, hd = 0, htx = 0, hty = 0] = matrixOf(
    r,
    now,
    'head',
  );
  const hull = [
    [-2, 2],
    [0, -8],
    [18, -6],
    [20, 4],
    [6, 10],
  ] as const;
  let area = 0;
  let gx = 0;
  let gy = 0;
  hull.forEach(([x, y], i) => {
    const [qx, qy] = hull[(i + 1) % hull.length] ?? [x, y];
    area += x * qy - qx * y;
    gx += (x + qx) * (x * qy - qx * y);
    gy += (y + qy) * (x * qy - qx * y);
  });
  [gx, gy] = [gx / (3 * area), gy / (3 * area)];
  near(
    [head?.[1] ?? 0, head?.[2] ?? 0, head?.[3] ?? 0],
    [ha * gx + hc * gy + htx, hb * gx + hd * gy + hty, -0.6 - Math.PI / 2],
    1e-4,
    'head on the centre of its hull, the inner point (8, 0) left out',
  );
  world.free();
});

void test('the joints pin each leg and the head at their bone origins: after a second of tumbling the pins on torso and limb stay within 0.5 px', () => {
  const r = compiled();
  const world = physics.world({ ...WORLD, gravity: [0, 400] });
  const now = poseAt(r, 'gallop', 0.3);
  const ragdoll = Ragdoll.fromPose(
    world,
    r,
    now,
    poseAt(r, 'gallop', 0.3 - STEP_S),
    STEP_S,
    SPEC,
  );
  const limp = new Float64Array(r.bones.length);
  for (let i = 0; i < 60; i += 1) {
    ragdoll.drive(now, limp);
    world.step();
  }
  const back = readBack(r, ragdoll);
  const torso = matrixOf(r, back, 'torso');
  for (const bone of DOLL.bones.filter((bone) => bone.parent === 'torso'))
    near(
      originOf(r, back, bone.name),
      onBone(torso, bone.x, bone.y),
      0.5,
      bone.name,
    );
  const slid = (torso[4] ?? 0) - (originOf(r, now, 'torso')[0] ?? 0);
  assert.ok(slid > 5, `the torso slid ${slid} px`);
  world.free();
});

void test('bones without a body ride the body above them rigidly, and a bone no body carries keeps its launch matrix', () => {
  const r = compiled();
  const world = physics.world({ ...WORLD, gravity: [0, 400] });
  const now = poseAt(r, 'gallop', 0.3, FACING_LEFT);
  const ragdoll = Ragdoll.fromPose(world, r, now, now, STEP_S, SPEC);
  for (let i = 0; i < 30; i += 1) world.step();
  const back = readBack(r, ragdoll);
  const hindleg = matrixOf(r, back, 'hindleg');
  const hoof = matrixOf(r, back, 'hoof');
  near(
    hoof.slice(4),
    onBone(hindleg, 30, 0),
    1e-9,
    'hoof origin on the hindleg tip',
  );
  near(
    hoof.slice(0, 4),
    hindleg.slice(0, 4),
    1e-9,
    'hoof turned with the hindleg',
  );
  assert.deepEqual(matrixOf(r, back, 'tail'), matrixOf(r, now, 'tail'));
  assert.deepEqual(matrixOf(r, back, 'root'), matrixOf(r, now, 'root'));
  world.free();
});

void test('Ragdoll.fromPose refuses poses of another rig, a dtS or thickness not above 0, a rig without bodies and a box bone of length 0', () => {
  const r = compiled();
  const world = physics.world(WORLD);
  const now = poseAt(r, 'gallop', 0);
  const other = compiled({
    ...DOLL,
    id: 'stub',
    bones: DOLL.bones.slice(0, 2),
    slots: [],
    skins: { default: {} },
    clips: {},
    physics: { torso: { shape: 'box' } },
  });
  assert.throws(
    () => Ragdoll.fromPose(world, r, now, createPose(other), STEP_S, SPEC),
    /got a pose of another rig; pass two poses of rig 'doll'/,
  );
  assert.throws(
    () => Ragdoll.fromPose(world, r, now, now, 0, SPEC),
    /dtS is the physics step from prev to now, a finite number of seconds above 0, not 0/,
  );
  assert.throws(
    () =>
      Ragdoll.fromPose(world, r, now, now, STEP_S, { ...SPEC, thickness: -1 }),
    /spec.thickness is px across a box or capsule, a finite number above 0, not -1/,
  );
  const still: RigDef = { ...DOLL, physics: {} };
  assert.throws(
    () => Ragdoll.fromPose(world, compiled(still), now, now, STEP_S, SPEC),
    /rig 'doll' has no RigDef.physics bodies/,
  );
  const flat: RigDef = {
    ...DOLL,
    bones: DOLL.bones.map((bone) =>
      bone.name === 'hindleg' ? { ...bone, length: 0 } : bone,
    ),
  };
  const flatRig = compiled(flat);
  assert.throws(
    () =>
      Ragdoll.fromPose(
        world,
        flatRig,
        createPose(flatRig),
        createPose(flatRig),
        STEP_S,
        SPEC,
      ),
    /bone 'hindleg' of rig 'doll' is a box body but has length 0/,
  );
  assert.deepEqual(rows(world), []);
  world.free();
});
