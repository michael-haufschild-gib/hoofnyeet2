import assert from 'node:assert/strict';
import test from 'node:test';
import { loadPhysics } from '../../physics/src/index.ts';
import {
  advance,
  createPose,
  playClip,
  type Pose,
  type RigEvent,
  sample,
  solveWorld,
  type Track,
} from '../../rig/src/index.ts';
import { Ragdoll } from '../src/index.ts';
import { compiled } from './fixtures/doll.ts';
import {
  angleOf,
  FACING_LEFT,
  near,
  poseAt,
  rows,
  SPEC,
  STEP_S,
  WORLD,
} from './support/doll.ts';

const physics = await loadPhysics();

/** The sim's tick rate; physics steps every second tick, at WORLD.hz. */
const SIM_HZ = 120;
/** The tick a kick launches the doll on, a physics step. */
const LAUNCH_TICK = 38;

/** What a display rate saw: the bodies at launch, the world's hash 30 steps on, and the frame's own pose at launch. */
interface Seen {
  readonly launched: number[][];
  readonly hash: string;
  readonly framePose: number;
}

/**
 * A presenter at `displayHz`: each frame runs the sim ticks due by its
 * time; every second tick it steps the world and keeps the last two
 * physics-step poses (sampled at aheadS 0); on LAUNCH_TICK it launches the
 * ragdoll from them. Each frame it also samples the pose it would draw,
 * at its own alpha, which the launch never reads.
 */
function present(displayHz: number): Seen {
  const r = compiled();
  const world = physics.world(WORLD);
  const tracks: Track[] = [];
  playClip(tracks, 0, 'gallop');
  const events: RigEvent[] = [];
  let now: Pose = createPose(r);
  let prev: Pose = createPose(r);
  const shown = createPose(r);
  let tick = 0;
  let ragdoll: Ragdoll<'doll' | 'ground'> | null = null;
  let framePose = 0;
  for (let frame = 1; ragdoll === null; frame += 1) {
    const due = Math.floor((frame * SIM_HZ) / displayHz);
    while (tick < due && ragdoll === null) {
      advance(r, tracks, SIM_HZ, events);
      tick += 1;
      if (tick % 2 !== 0) continue;
      world.step();
      [prev, now] = [now, prev];
      sample(r, tracks, 0, now);
      solveWorld(r, now, FACING_LEFT);
      if (tick === LAUNCH_TICK)
        ragdoll = Ragdoll.fromPose(world, r, now, prev, STEP_S, SPEC);
    }
    const alpha = (frame * SIM_HZ) / displayHz - due;
    sample(r, tracks, alpha / SIM_HZ, shown);
    solveWorld(r, shown, FACING_LEFT);
    framePose = angleOf(r, shown, 'foreleg');
  }
  const launched = rows(world);
  for (let i = 0; i < 30; i += 1) world.step();
  const seen = { launched, hash: world.hash(), framePose };
  world.free();
  return seen;
}

void test('equal launch velocity at 60 and 144 Hz cadence: a ragdoll launched from physics-step poses leaves alike, and its world hashes alike 30 steps on', () => {
  const at60 = present(60);
  const at144 = present(144);
  assert.deepEqual(at144.launched, at60.launched);
  assert.equal(at144.hash, at60.hash);
  assert.notEqual(at144.framePose, at60.framePose);
  const r = compiled();
  const t = LAUNCH_TICK / SIM_HZ;
  const swing =
    (angleOf(r, poseAt(r, 'gallop', t, FACING_LEFT), 'foreleg') -
      angleOf(r, poseAt(r, 'gallop', t - STEP_S, FACING_LEFT), 'foreleg')) /
    STEP_S;
  const foreleg = at60.launched[2] ?? [];
  near([foreleg[6] ?? 0], [swing], 1e-4, 'foreleg spin at launch');
  assert.ok(
    swing < -1,
    `facing left, the foreleg swings back at ${swing} rad/s`,
  );
});
