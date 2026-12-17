/**
 * Worlds the physics tests share: 40 px to the metre at 60 Hz, a ground
 * slab, and helpers to read one body back.
 */

import {
  BODY_STRIDE,
  type BodyDesc,
  type BodyId,
  type PhysicsLoader,
  type PhysicsWorld,
  type WorldOptions,
} from '../../src/index.ts';

/** The layers of the test worlds: ghosts collide with nothing. */
export type TestLayer = 'body' | 'ground' | 'ghost';

/** 60 Hz, 400 px/s² down, 40 px per metre, three layers, 64 bodies. */
export const OPTIONS: WorldOptions<TestLayer> = {
  hz: 60,
  gravity: [0, 400],
  unitsPerMetre: 40,
  layers: { body: ['body', 'ground'], ground: [], ghost: [] },
  maxBodies: 64,
};

/** A 40 px box of the body layer at (x, y). */
export function box(x: number, y: number): BodyDesc<TestLayer> {
  return {
    kind: 'dynamic',
    x,
    y,
    angle: 0,
    layer: 'body',
    shape: { type: 'box', w: 40, h: 40 },
  };
}

/** A fixed 800 by 40 px slab whose top is at y = 180. */
export function ground(world: PhysicsWorld<TestLayer>): BodyId {
  return world.spawn({
    kind: 'fixed',
    x: 0,
    y: 200,
    angle: 0,
    layer: 'ground',
    shape: { type: 'box', w: 800, h: 40 },
  });
}

/** One body's row of read(), or null when read() leaves it out. */
export function row(
  world: PhysicsWorld<TestLayer>,
  id: BodyId,
): number[] | null {
  const out = new Float64Array(OPTIONS.maxBodies * BODY_STRIDE);
  const n = world.read(out);
  for (let i = 0; i < n; i += 1)
    if (out[i * BODY_STRIDE] === id)
      return Array.from(out.subarray(i * BODY_STRIDE, (i + 1) * BODY_STRIDE));
  return null;
}

/** The ids read() writes, in order. */
export function ids(world: PhysicsWorld<TestLayer>): number[] {
  const out = new Float64Array(OPTIONS.maxBodies * BODY_STRIDE);
  const n = world.read(out);
  return Array.from({ length: n }, (_, i) => out[i * BODY_STRIDE] ?? 0);
}

/** list[i], which the caller knows is there. */
export function at<T>(list: readonly T[], i: number): T {
  const item = list[i];
  if (item === undefined)
    throw new RangeError(`no item ${i} of ${list.length}`);
  return item;
}

/** Steps n times. */
export function steps(world: PhysicsWorld<TestLayer>, n: number): void {
  for (let i = 0; i < n; i += 1) world.step();
}

/**
 * A busy scene, the same every call: a ground, a hinged chain of six
 * capsules driven by motors, a pile of boxes and hulls, impulses at fixed
 * ticks, two despawns and a late spawn. Returns the hash every 30 steps.
 */
export function busyScene(physics: PhysicsLoader, kick = 300): string[] {
  const world = physics.world(OPTIONS);
  ground(world);
  const links: BodyId[] = [];
  for (let i = 0; i < 6; i += 1)
    links.push(
      world.spawn({
        kind: i === 0 ? 'kinematic' : 'dynamic',
        x: -200 + i * 30,
        y: -100,
        angle: 0,
        vx: i === 0 ? 20 : 0,
        layer: 'body',
        shape: { type: 'capsule', r: 8, h: 30 },
      }),
    );
  const joints = links.slice(1).map((link, i) =>
    world.joint({
      a: at(links, i),
      b: link,
      kind: 'revolute',
      anchorA: [15, 0],
      anchorB: [-15, 0],
      limits: [-1, 1],
    }),
  );
  const pile: BodyId[] = [];
  for (let i = 0; i < 24; i += 1)
    pile.push(
      world.spawn(
        i % 3 === 0
          ? {
              kind: 'dynamic',
              x: (i % 6) * 45 - 40,
              y: -Math.floor(i / 6) * 45,
              angle: i * 0.1,
              layer: 'body',
              density: 2,
              shape: { type: 'hull', points: [0, -20, 20, 15, -20, 15] },
            }
          : box((i % 6) * 45 - 40, -Math.floor(i / 6) * 45),
      ),
    );
  const hashes: string[] = [];
  for (let tick = 1; tick <= 300; tick += 1) {
    joints.forEach((joint, i) => {
      if (tick <= 100 || i < 4)
        world.motor(joint, Math.sin(tick / 20 + i) * 0.8, 300, 40, 1e4);
    });
    if (tick % 50 === 0) world.impulse(at(pile, tick % 24), kick, -200, 50);
    if (tick === 100) {
      world.despawn(at(pile, 3));
      world.despawn(at(links, 5));
    }
    if (tick === 120) world.spawn(box(60, -300));
    world.step();
    world.contacts(() => undefined);
    if (tick % 30 === 0) hashes.push(world.hash());
  }
  world.free();
  return hashes;
}
