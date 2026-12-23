import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compileRig,
  composeSkin,
  createPose,
  IDENTITY_AFFINE,
  POSE_STRIDE,
  playClip,
  sample,
  solveSocket,
  solveWorld,
  type Pose,
  type Rig,
  type Track,
} from '../../../../packages/rig/src/index';
import {
  headlinerRig,
  type HeadlinerPlan,
} from '../../src/rigs/headliners/joints';
import { MIDNIGHT } from '../../src/rigs/midnight';
import { bankHeadliner } from '../../src/view/headliners/bank';

type Move = 'idle' | 'wear' | 'pitch' | 'charge' | 'struck';

function actor(plan: HeadlinerPlan) {
  const sheet = new Set(['0', '1', '2', '3', '4', '5']);
  const result = compileRig(headlinerRig(plan), sheet);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

function show(rig: Rig, move: Move, fraction: number) {
  const pose = createPose(rig);
  const tracks: Track[] = [];
  playClip(tracks, 0, move).time = fraction;
  sample(rig, tracks, 0, pose);
  solveWorld(rig, pose, IDENTITY_AFFINE);
  return pose;
}

function joint(rig: Rig, pose: Pose, name: string, x = 0, y = 0) {
  const index = rig.boneIndex.get(name);
  if (index === undefined) throw new Error('Missing joint ' + name);
  const offset = index * POSE_STRIDE;
  const [a = 0, b = 0, c = 0, d = 0, u = 0, v = 0] = pose.world.subarray(
    offset,
    offset + POSE_STRIDE,
  );
  return { x: u + a * x + c * y, y: v + b * x + d * y };
}

function visible(rig: Rig, pose: Pose, cell: string) {
  return rig.slots.filter(
    (_, index) => rig.attachments[pose.attachment[index] ?? -1] === cell,
  );
}

void test('Ray keeps both springs on the same brass bolts through a bank and the shade stays seated when the bulb flashes', () => {
  const rig = actor(MIDNIGHT.ray);
  const skin = composeSkin(rig, ['default']);
  const aim = { x: 0, y: 0 };
  const contact = { x: 0, y: 0 };
  const turn = (p: number, strike: number) => {
    const pose = show(rig, 'struck', strike);
    bankHeadliner(rig, skin, pose, MIDNIGHT.ray.front, p, aim, contact);
    const base = joint(rig, pose, 'iron', 0, -37);
    const elbow = joint(rig, pose, 'elbow');
    const link = joint(rig, pose, 'elbow', -130);
    const wrist = joint(rig, pose, 'wrist');
    const end = joint(rig, pose, 'wrist', -141);
    const cap = joint(rig, pose, 'shade');
    assert.ok(Math.hypot(base.x - elbow.x, base.y - elbow.y) < 0.01);
    assert.ok(Math.hypot(link.x - wrist.x, link.y - wrist.y) < 0.01);
    assert.ok(Math.hypot(end.x - cap.x, end.y - cap.y) < 0.01);
    return cap;
  };
  for (const side of [-1, 1]) {
    for (let i = 1; i <= 60; i++) {
      const p = (side * i) / 60;
      for (const cut of [0.16, 0.76]) {
        const before = turn(p, cut - 0.00001);
        const after = turn(p, cut + 0.00001);
        assert.ok(Math.hypot(before.x - after.x, before.y - after.y) < 0.1);
      }
    }
  }
});

void test('each midnight act loops idle and wear without a jump and puts every prop away after impact', () => {
  for (const plan of Object.values(MIDNIGHT)) {
    const rig = actor(plan);
    for (const move of ['idle', 'wear'] as const) {
      const start = show(rig, move, 0);
      const end = show(rig, move, 1);
      assert.deepEqual(end.local, start.local, rig.id);
      assert.deepEqual(end.attachment, start.attachment, rig.id);
    }
    const reset = show(rig, 'struck', 1);
    assert.deepEqual(reset.local, rig.setup, rig.id);
    assert.deepEqual(reset.attachment, rig.setupAttachment, rig.id);
  }
});

void test('Madame Forceps shuts both blades on a single pin and never drops either glove when they fly onto her beak', () => {
  const rig = actor(MIDNIGHT.forceps);
  for (const move of ['idle', 'wear', 'pitch', 'charge', 'struck'] as const) {
    for (let i = 0; i <= 50; i += 1) {
      const pose = show(rig, move, i / 50);
      assert.deepEqual(joint(rig, pose, 'upper'), joint(rig, pose, 'lower'));
      assert.equal(visible(rig, pose, '3').length, 2);
    }
  }
  const gap = (fraction: number) => {
    const p = show(rig, 'charge', fraction);
    return (
      joint(rig, p, 'lower', -79, -16).y - joint(rig, p, 'upper', -79, -16).y
    );
  };
  assert.ok(gap(0.32) > 100);
  assert.ok(gap(1) > 0 && gap(1) < 32);
  assert.deepEqual(visible(rig, show(rig, 'struck', 0.5), '3'), [
    'shush',
    'hush',
  ]);
});

void test('a return on the Hand of Cod inflates one guppy per finger from thumb to pinkie and clears all five before recovery', () => {
  const rig = actor(MIDNIGHT.codfish);
  const fish = (t: number) => visible(rig, show(rig, 'struck', t), '4');
  assert.deepEqual(
    [0, 0.1, 0.16, 0.22, 0.28, 0.34, 0.75, 0.9].map((t) => fish(t).length),
    [0, 1, 2, 3, 4, 5, 2, 0],
  );
  assert.deepEqual(fish(0.34), ['roe', 'fry', 'minnow', 'sprat', 'giblet']);
  const p = show(rig, 'struck', 0.42);
  const centers = fish(0.42).map((f) => joint(rig, p, f));
  for (const [i, a] of centers.entries()) {
    for (const b of centers.slice(i + 1)) {
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 38);
    }
  }
});

void test('Brenda pecks the loaded egg against her feathers before release and folds her crown on a return', () => {
  const rig = actor(MIDNIGHT.brenda);
  const grip = new Float64Array(6);
  const beakToEgg = (t: number) => {
    const p = show(rig, 'pitch', t);
    const beak = joint(rig, p, 'beak', -89, -38);
    solveSocket(rig, p, 'feed', grip);
    return Math.hypot(beak.x - (grip[4] ?? 0), beak.y - (grip[5] ?? 0));
  };
  assert.ok(beakToEgg(0.35) > 90);
  assert.ok(beakToEgg(0.55) < 38);
  assert.ok(beakToEgg(0.72) > beakToEgg(0.55));
  const tip = (t: number) =>
    joint(rig, show(rig, 'struck', t), 'crown', 0, -70);
  assert.ok(tip(0.45).y - tip(0).y > 65);
  assert.deepEqual(tip(1), tip(0));
});
