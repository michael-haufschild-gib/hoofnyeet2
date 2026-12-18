import assert from 'node:assert/strict';
import test from 'node:test';
import { BODY_STRIDE, loadPhysics } from '../../physics/src/index.ts';
import {
  type Affine,
  createPose,
  IDENTITY_AFFINE,
  type Pose,
  type Rig,
  setupPose,
  solveWorld,
} from '../../rig/src/index.ts';
import { Ragdoll } from '../src/index.ts';
import { compiled, DOLL } from './fixtures/doll.ts';
import {
  between,
  type DollLayer,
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
  steps,
  WORLD,
} from './support/doll.ts';

const physics = await loadPhysics();

/** The setup pose with the hindleg turned to `hindleg` rad from the torso, solved with `root`. */
function reaching(r: Rig, hindleg: number, root: Affine): Pose {
  const p = createPose(r);
  setupPose(r, p);
  p.local[(r.boneIndex.get('hindleg') ?? 0) * 6 + 2] = hindleg;
  solveWorld(r, p, root);
  return p;
}

/** Weights of 0 for every bone but `name`, which gets `w`. */
function weights(r: Rig, name: string, w: number): Float64Array {
  const out = new Float64Array(r.bones.length);
  out[r.boneIndex.get(name) ?? 0] = w;
  return out;
}

/** Drives the doll's hindleg toward `target` for 2 s and returns its angle from the torso. */
function reach(root: Affine, target: number, w: number): number {
  const r = compiled();
  const world = physics.world(WORLD);
  const start = poseAt(r, 'gallop', 0, root);
  const ragdoll = Ragdoll.fromPose(world, r, start, start, STEP_S, SPEC);
  const aim = reaching(r, target, root);
  for (let i = 0; i < 120; i += 1) {
    ragdoll.drive(aim, weights(r, 'hindleg', w));
    world.step();
  }
  const back = readBack(r, ragdoll);
  world.free();
  return between(r, back, 'torso', 'hindleg');
}

void test('drive at weight 1 turns the hindleg to the angle the target pose gives it within 0.02 rad, facing right or mirrored left', () => {
  assert.ok(Math.abs(reach(IDENTITY_AFFINE, 1.1, 1) - 1.1) < 0.02);
  assert.ok(Math.abs(reach(FACING_LEFT, 1.1, 1) + 1.1) < 0.02);
});

void test('drive at weight 0 leaves the hindleg limp where it launched, and a target past the limits stops at the limit, mirrored when facing left', () => {
  assert.ok(Math.abs(reach(IDENTITY_AFFINE, 1.1, 0) - 1.6) < 1e-3);
  assert.ok(Math.abs(reach(IDENTITY_AFFINE, 2.9, 1) - 2.3) < 0.03);
  assert.ok(Math.abs(reach(FACING_LEFT, 2.9, 1) + 2.3) < 0.03);
  assert.ok(Math.abs(reach(FACING_LEFT, 0.2, 1) + 0.8) < 0.03);
});

/** How far bone `child`'s origin is from where bone `parent` holds (x, y) in `p`, px. */
function gapOf(
  r: Rig,
  p: Pose,
  parent: string,
  child: string,
  x: number,
  y: number,
): number {
  const [px, py] = onBone(matrixOf(r, p, parent), x, y);
  const [cx, cy] = originOf(r, p, child);
  return Math.hypot(cx - px, cy - py);
}

void test('detach frees the foreleg: a new body flies on as the old one moved, unpinned from the torso, and calling it again returns that body', () => {
  const r = compiled();
  const world = physics.world(WORLD);
  const now = poseAt(r, 'gallop', 0.3);
  const ragdoll = Ragdoll.fromPose(
    world,
    r,
    now,
    poseAt(r, 'gallop', 0.3 - STEP_S),
    STEP_S,
    SPEC,
  );
  steps(world, 5);
  const before = rows(world).find((row) => row[0] === 3) ?? [];
  const freed = ragdoll.detach('foreleg');
  const after = rows(world).find((row) => row[0] === freed) ?? [];
  assert.deepEqual([freed, ragdoll.detach('foreleg')], [5, 5]);
  near(
    after.slice(1),
    before.slice(1),
    1e-6,
    'the new foreleg body where the old one was, moving as it moved',
  );
  world.impulse(freed, 400, 0);
  steps(world, 30);
  const gap = gapOf(r, readBack(r, ragdoll), 'torso', 'foreleg', 34, 6);
  assert.ok(gap > 20, `the foreleg flew ${gap} px from its hip`);
  assert.deepEqual(
    rows(world).map((row) => row[0]),
    [1, 2, 4, 5],
  );
  world.free();
});

void test('detach keeps the bodies hanging from a detached limb jointed to its new body: a hoof body stays on the torn-off hindleg tip within 0.5 px', () => {
  const r = compiled({
    ...DOLL,
    physics: { ...DOLL.physics, hoof: { shape: 'box' } },
  });
  const world = physics.world({ ...WORLD, gravity: [0, 400] });
  const now = poseAt(r, 'gallop', 0.3);
  const ragdoll = Ragdoll.fromPose(world, r, now, now, STEP_S, SPEC);
  const hindleg = ragdoll.detach('hindleg');
  world.impulse(hindleg, -300, -200);
  steps(world, 60);
  const back = readBack(r, ragdoll);
  assert.ok(gapOf(r, back, 'hindleg', 'hoof', 30, 0) < 0.5);
  assert.ok(gapOf(r, back, 'torso', 'hindleg', 4, 6) > 10);
  assert.deepEqual([hindleg, ragdoll.detach('torso')], [6, 1]);
  assert.throws(
    () => ragdoll.detach('tail'),
    /bone 'tail' of rig 'doll' has no body; detach one of torso, head, foreleg, hindleg, hoof/,
  );
  world.free();
});

void test('free despawns every body once, and the ragdoll then refuses to drive, read or detach', () => {
  const r = compiled();
  const world = physics.world<DollLayer>(WORLD);
  const now = poseAt(r, 'gallop', 0);
  const ragdoll = Ragdoll.fromPose(world, r, now, now, STEP_S, SPEC);
  ragdoll.free();
  ragdoll.free();
  assert.deepEqual(rows(world), []);
  world.step();
  const weight = new Float64Array(r.bones.length);
  assert.throws(
    () => ragdoll.drive(now, weight),
    /this ragdoll was freed; make another with Ragdoll.fromPose/,
  );
  assert.throws(
    () => ragdoll.readInto(createPose(r)),
    /this ragdoll was freed/,
  );
  assert.throws(() => ragdoll.detach('torso'), /this ragdoll was freed/);
  world.free();
});

void test('readInto finds its bodies among more bodies than its buffer first holds, and drive refuses too few weights', () => {
  const r = compiled();
  const world = physics.world({ ...WORLD, maxBodies: 200 });
  for (let i = 0; i < 150; i += 1)
    world.spawn({
      kind: 'fixed',
      x: i * 50,
      y: 900,
      angle: 0,
      layer: 'ground',
      shape: { type: 'box', w: 10, h: 10 },
    });
  const now = poseAt(r, 'gallop', 0.2);
  const ragdoll = Ragdoll.fromPose(world, r, now, now, STEP_S, SPEC);
  const back = readBack(r, ragdoll);
  for (const bone of ['torso', 'head', 'hoof'])
    near(matrixOf(r, back, bone), matrixOf(r, now, bone), 1e-3, bone);
  assert.equal(world.read(new Float64Array(200 * BODY_STRIDE)), 154);
  assert.throws(
    () => ragdoll.drive(now, new Float64Array(2)),
    /drive got 2 weights; give one per bone of rig 'doll' \(7\)/,
  );
  world.free();
});
