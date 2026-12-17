import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type BodyId,
  type JointDesc,
  type JointId,
  loadPhysics,
  type PhysicsWorld,
} from '../src/index.ts';
import { OPTIONS, row, steps, type TestLayer } from './support/scene.ts';

const physics = await loadPhysics();
const TARGET = Math.PI / 3;

/** A hinge without gravity: a fixed post at the origin and one body pinned to it. */
interface Hinge {
  readonly world: PhysicsWorld<TestLayer>;
  readonly joint: JointId;
  readonly body: BodyId;
}

/**
 * A wheel turning on its centre, or a 40 px limb pinned at one end, the way
 * a ragdoll's bones hang from each other.
 */
function hinge(part: 'wheel' | 'limb', limits?: JointDesc['limits']): Hinge {
  const world = physics.world({ ...OPTIONS, gravity: [0, 0] });
  const post = world.spawn({
    kind: 'fixed',
    x: 0,
    y: 0,
    angle: 0,
    layer: 'body',
    shape: { type: 'box', w: 20, h: 20 },
  });
  const offset = part === 'wheel' ? 0 : 40;
  const body = world.spawn({
    kind: 'dynamic',
    x: offset,
    y: 0,
    angle: 0,
    layer: 'body',
    shape:
      part === 'wheel'
        ? { type: 'capsule', r: 20, h: 40 }
        : { type: 'box', w: 40, h: 10 },
  });
  const joint = world.joint({
    a: post,
    b: body,
    kind: 'revolute',
    anchorA: [0, 0],
    anchorB: [-offset, 0],
    limits,
  });
  return { world, joint, body };
}

/** The body's angle, radians. */
function angleOf({ world, body }: Hinge): number {
  return row(world, body)?.[3] ?? Number.NaN;
}

void test('a position motor of stiffness 400 and damping 40 turns a wheel to π/3 within 1 s and settles there without overshoot', () => {
  const wheel = hinge('wheel');
  wheel.world.motor(wheel.joint, TARGET, 400, 40, 1e6);
  let peak = 0;
  for (let i = 0; i < 60; i += 1) {
    wheel.world.step();
    peak = Math.max(peak, angleOf(wheel));
  }
  assert.ok(
    Math.abs(angleOf(wheel) - TARGET) < 1e-3,
    `angle ${angleOf(wheel)}`,
  );
  assert.ok(peak < TARGET + 1e-3, `peak ${peak}`);
  wheel.world.free();
});

void test('a motor drives a limb pinned at one end to π/3 within 0.01 rad after 2 s, its far end swinging with it', () => {
  const limb = hinge('limb');
  limb.world.motor(limb.joint, TARGET, 1000, 200, 1e6);
  steps(limb.world, 120);
  const [, x, y, angle] = row(limb.world, limb.body) ?? [];
  assert.ok(Math.abs((angle ?? 0) - TARGET) < 0.01, `angle ${angle}`);
  assert.ok(Math.abs((x ?? 0) - 40 * Math.cos(TARGET)) < 0.5, `x ${x}`);
  assert.ok(Math.abs((y ?? 0) - 40 * Math.sin(TARGET)) < 0.5, `y ${y}`);
  limb.world.free();
});

void test('joint limits of [-0.2, 0.4] stop a limb driven toward π/3 at 0.4 rad', () => {
  const limb = hinge('limb', [-0.2, 0.4]);
  limb.world.motor(limb.joint, TARGET, 1000, 200, 1e6);
  steps(limb.world, 120);
  assert.ok(Math.abs(angleOf(limb) - 0.4) < 0.01, `angle ${angleOf(limb)}`);
  limb.world.free();
});

void test('a motor capped at a max force of 0 leaves the wheel at angle 0 however stiff it is', () => {
  const wheel = hinge('wheel');
  wheel.world.motor(wheel.joint, TARGET, 400, 40, 0);
  steps(wheel.world, 60);
  assert.equal(angleOf(wheel), 0);
  wheel.world.free();
});

void test('a fixed joint welds two bodies at their spawn angle apart and refuses a motor or limits', () => {
  const world = physics.world(OPTIONS);
  const square = { type: 'box', w: 20, h: 20 } as const;
  const a = world.spawn({
    kind: 'dynamic',
    x: 0,
    y: 0,
    angle: 0,
    layer: 'body',
    shape: square,
  });
  const b = world.spawn({
    kind: 'dynamic',
    x: 30,
    y: 0,
    angle: 0.5,
    layer: 'body',
    shape: square,
  });
  const weld = world.joint({
    a,
    b,
    kind: 'fixed',
    anchorA: [15, 0],
    anchorB: [-15, 0],
  });
  world.impulse(a, 0, 0, 400);
  steps(world, 90);
  const turned = row(world, a)?.[3] ?? 0;
  assert.ok(Math.abs(turned) > 0.1, `a turned ${turned}`);
  assert.ok(Math.abs((row(world, b)?.[3] ?? 0) - turned - 0.5) < 1e-3);
  assert.throws(
    () => world.motor(weld, 0, 1, 1, 1),
    /joint 1 is fixed; motors drive revolute joints/,
  );
  assert.throws(
    () =>
      world.joint({
        a,
        b,
        kind: 'fixed',
        anchorA: [0, 0],
        anchorB: [0, 0],
        limits: [0, 1],
      }),
    /limits apply to revolute joints only/,
  );
  assert.throws(
    () =>
      world.joint({
        a,
        b,
        kind: 'revolute',
        anchorA: [0, 0],
        anchorB: [0, 0],
        limits: [1, 0],
      }),
    /limits are \[min, max\], not \[1, 0\]/,
  );
  world.free();
});
