import assert from 'node:assert/strict';
import test from 'node:test';
import { BODY_STRIDE, bodyBudget, loadPhysics } from '../src/index.ts';
import {
  box,
  ground,
  ids,
  OPTIONS,
  row,
  steps,
  type TestLayer,
} from './support/scene.ts';

const physics = await loadPhysics();

void test('a box spawned at (120, -40) reads back there at rest, then falls at 400 px/s after 1 s of 400 px/s² gravity', () => {
  const world = physics.world(OPTIONS);
  const id = world.spawn(box(120, -40));
  assert.deepEqual(row(world, id), [id, 120, -40, 0, 0, 0, 0]);
  steps(world, 60);
  const [, x, , angle, vx, vy, w] = row(world, id) ?? [];
  assert.deepEqual([x, angle, vx, w], [120, 0, 0, 0]);
  assert.ok(Math.abs((vy ?? 0) - 400) < 1e-3, `vy ${vy}`);
  world.free();
});

void test('spawn velocity and spin are px/s and rad/s, and an impulse of 40 kg·px/s adds 40 px/s to a 1 kg box', () => {
  const world = physics.world({ ...OPTIONS, gravity: [0, 0] });
  const id = world.spawn({ ...box(0, 0), vx: 80, spin: 2 });
  assert.deepEqual(row(world, id)?.slice(4), [80, 0, 2]);
  world.impulse(id, 40, 0);
  const vx = row(world, id)?.[4] ?? 0;
  assert.ok(Math.abs(vx - 120) < 1e-4, `vx ${vx}`);
  world.free();
});

void test('read writes BODY_STRIDE numbers per body in spawn order and stops at the bodies its buffer holds', () => {
  const world = physics.world(OPTIONS);
  const spawned = [
    world.spawn(box(0, 0)),
    world.spawn(box(50, 0)),
    world.spawn(box(100, 0)),
  ];
  assert.deepEqual(ids(world), spawned);
  const two = new Float64Array(2 * BODY_STRIDE + 3);
  assert.equal(world.read(two), 2);
  assert.deepEqual([two[0], two[BODY_STRIDE]], spawned.slice(0, 2));
  world.free();
});

void test('capsules and hulls collide like boxes: each lands on the ground slab with its lowest point at y = 180', () => {
  const world = physics.world(OPTIONS);
  ground(world);
  const capsule = world.spawn({
    kind: 'dynamic',
    x: -100,
    y: 0,
    angle: 0,
    layer: 'body',
    shape: { type: 'capsule', r: 10, h: 60 },
  });
  const hull = world.spawn({
    kind: 'dynamic',
    x: 100,
    y: 0,
    angle: 0,
    layer: 'body',
    shape: { type: 'hull', points: [-30, 10, 30, 10, 0, -20] },
  });
  steps(world, 180);
  assert.ok(Math.abs((row(world, capsule)?.[2] ?? 0) - 150) < 0.5);
  assert.ok(Math.abs((row(world, hull)?.[2] ?? 0) - 170) < 0.5);
  world.free();
});

void test('spawn refuses a degenerate shape, a bad number, a moving fixed body or an unknown layer, and leaves the world without that body', () => {
  const world = physics.world(OPTIONS);
  const at = (shape: Parameters<typeof world.spawn>[0]['shape']) => ({
    ...box(0, 0),
    shape,
  });
  assert.throws(
    () => world.spawn(at({ type: 'capsule', r: 10, h: 15 })),
    /at least 2r \(20\), not 15/,
  );
  assert.throws(
    () => world.spawn(at({ type: 'hull', points: [0, 0, 10, 10, 20, 20] })),
    /on or near one line; a hull must be at least 2% as wide as it is long/,
  );
  assert.throws(
    () => world.spawn(at({ type: 'hull', points: [0, 0, 40, 0, 20, 0.4] })),
    /near one line/,
  );
  assert.throws(
    () => world.spawn(at({ type: 'hull', points: [5, 5, 5, 5, 5, 5] })),
    /near one line/,
  );
  assert.throws(
    () => world.spawn(at({ type: 'hull', points: [0, 0, 10, 10] })),
    /at least three points/,
  );
  assert.throws(
    () => world.spawn(at({ type: 'box', w: 0, h: 10 })),
    /box w must be a finite number above 0, not 0/,
  );
  assert.throws(
    () => world.spawn({ ...box(0, 0), x: Number.NaN }),
    /a body desc must be finite, not NaN/,
  );
  assert.throws(
    () => world.spawn({ ...box(0, 0), density: -1 }),
    /density must be/,
  );
  for (const moving of [{ vx: 300 }, { vy: -1 }, { spin: 2 }])
    assert.throws(
      () => world.spawn({ ...box(0, 0), kind: 'fixed', ...moving }),
      /a fixed body never moves, so give it no vx, vy or spin/,
    );
  const loose = physics.world<string>(OPTIONS);
  assert.throws(
    () => loose.spawn({ ...box(0, 0), layer: 'debris' }),
    /debris is not one of this world's layers/,
  );
  loose.free();
  assert.deepEqual(ids(world), []);
  world.free();
});

void test('a world of maxBodies 2 refuses a third spawn and names despawning the oldest debris as the fix', () => {
  const world = physics.world({ ...OPTIONS, maxBodies: 2 });
  world.spawn(box(0, 0));
  world.spawn(box(50, 0));
  assert.throws(
    () => world.spawn(box(100, 0)),
    /holds maxBodies \(2\) live bodies; despawn one, such as the oldest debris/,
  );
  world.free();
});

void test('bodyBudget is 64 bodies on desktop and 32 on mobile, halved at render tier 3 only', () => {
  assert.deepEqual(
    [
      bodyBudget('desktop', 0),
      bodyBudget('desktop', 1),
      bodyBudget('desktop', 2),
      bodyBudget('desktop', 3),
    ],
    [64, 64, 64, 32],
  );
  assert.deepEqual(
    [bodyBudget('mobile', 2), bodyBudget('mobile', 3)],
    [32, 16],
  );
});

void test('world options with no rate, a zero scale, a non-finite gravity or a fractional cap are refused by name', () => {
  const world = (o: Partial<typeof OPTIONS>) => () =>
    physics.world<TestLayer>({ ...OPTIONS, ...o });
  assert.throws(world({ hz: 0 }), /hz must be a finite number above 0, not 0/);
  assert.throws(world({ unitsPerMetre: 0 }), /unitsPerMetre must be/);
  assert.throws(
    world({ gravity: [0, Number.POSITIVE_INFINITY] }),
    /gravity must be finite/,
  );
  assert.throws(
    world({ maxBodies: 1.5 }),
    /maxBodies must be a whole number above 0, not 1.5/,
  );
});

void test('a freed world refuses every call but a second free, which does nothing', () => {
  const world = physics.world(OPTIONS);
  const id = world.spawn(box(0, 0));
  world.free();
  world.free();
  const freed = /this world was freed; load a new one/;
  assert.throws(() => world.step(), freed);
  assert.throws(() => world.read(new Float64Array(BODY_STRIDE)), freed);
  assert.throws(() => world.hash(), freed);
  assert.throws(() => world.spawn(box(0, 0)), freed);
  assert.throws(() => world.impulse(id, 1, 0), freed);
});
